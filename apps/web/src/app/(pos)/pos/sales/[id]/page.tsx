'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Printer } from 'lucide-react';
import { getSale, voidSale } from '@/features/pos/service';
import { SaleReceipt } from '@/features/pos/sale-receipt';
import { SaleReturnForm } from '@/features/pos/sale-return-form';
import { useActiveOrganization } from '@/features/organizations/active-organization-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { formatMoney } from '@/utils/money';
import type { Sale, SaleReturn } from '@/types';

function SaleDetailContent() {
  const params = useParams<{ id: string }>();
  const saleId = params?.id;
  const searchParams = useSearchParams();
  const autoPrint = searchParams?.get('print') === '1';

  const { activeOrganization } = useActiveOrganization();
  const organizationId = activeOrganization?.id;

  const [sale, setSale] = useState<Sale | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [confirmingVoid, setConfirmingVoid] = useState(false);
  const [voiding, setVoiding] = useState(false);
  const [voidError, setVoidError] = useState<string | null>(null);
  const [returning, setReturning] = useState(false);
  const [returnNotice, setReturnNotice] = useState<string | null>(null);

  const autoPrintFired = useRef(false);

  useEffect(() => {
    if (!organizationId || !saleId) return;
    let cancelled = false;
    (async () => {
      try {
        const result = await getSale(organizationId, saleId);
        if (!cancelled) setSale(result);
      } catch {
        if (!cancelled) {
          setLoadError('Unable to load the sale. It may belong to another organization.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [organizationId, saleId]);

  useEffect(() => {
    if (!autoPrint || !sale || autoPrintFired.current) return;
    autoPrintFired.current = true;
    window.print();
  }, [autoPrint, sale]);

  const onVoid = async () => {
    if (!organizationId || !sale) return;
    setVoiding(true);
    setVoidError(null);
    try {
      const voided = await voidSale(organizationId, sale.id);
      setSale(voided);
      setConfirmingVoid(false);
    } catch (caught) {
      setVoidError(
        caught instanceof ApiError ? caught.message : 'Unable to void the sale.',
      );
    } finally {
      setVoiding(false);
    }
  };

  const onReturnRecorded = async (created: SaleReturn) => {
    setReturning(false);
    setReturnNotice(
      `Return ${created.document_number} recorded: ${formatMoney(
        created.refund_total,
        created.currency,
      )} refunded.`,
    );
    if (!organizationId || !saleId) return;
    try {
      setSale(await getSale(organizationId, saleId));
    } catch {
      // The return is recorded; a failed refresh only leaves the page stale.
    }
  };

  if (!activeOrganization) {
    return <p className="text-sm text-on-surface-variant">Select an organization first.</p>;
  }

  if (loadError) {
    return (
      <p role="alert" className="text-sm text-red-600">
        {loadError}
      </p>
    );
  }

  if (loading || !sale) {
    return (
      <p className="text-sm text-on-surface-variant" aria-live="polite">
        Loading sale…
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href="/pos/sales"
          className="inline-flex h-9 items-center rounded-full px-3 text-sm font-medium text-on-surface-variant transition-colors hover:bg-secondary-container"
        >
          ← Back to sales
        </Link>
        <div className="flex items-center gap-2">
          {sale.status === 'finalized' && !returning && (
            <Button variant="ghost" onClick={() => setReturning(true)}>
              Return items
            </Button>
          )}
          {sale.status === 'finalized' &&
            !confirmingVoid &&
            (sale.returns?.length ?? 0) === 0 && (
              <Button variant="ghost" onClick={() => setConfirmingVoid(true)}>
                Void sale
              </Button>
            )}
          <Button onClick={() => window.print()}>
            <Printer className="mr-2 h-4 w-4" aria-hidden="true" />
            Print
          </Button>
        </div>
      </div>

      {returnNotice && (
        <p
          role="status"
          className="rounded-2xl bg-surface p-4 text-sm text-on-surface print:hidden"
        >
          {returnNotice}
        </p>
      )}

      {returning && (
        <SaleReturnForm
          organizationId={activeOrganization.id}
          sale={sale}
          currency={sale.currency}
          onRecorded={(created) => void onReturnRecorded(created)}
          onCancel={() => setReturning(false)}
        />
      )}

      {confirmingVoid && (
        <div
          role="alertdialog"
          aria-label="Void this sale"
          className="space-y-3 rounded-2xl bg-danger-container p-4 text-on-danger-container print:hidden"
        >
          <p className="text-sm font-medium">
            Void sale {sale.document_number}? The stock returns to{' '}
            {sale.location?.name ?? 'its location'} and this cannot be undone.
          </p>
          {voidError && (
            <p role="alert" className="text-sm">
              {voidError}
            </p>
          )}
          <div className="flex gap-2">
            <Button disabled={voiding} onClick={() => void onVoid()}>
              {voiding ? 'Voiding…' : 'Void sale'}
            </Button>
            <Button
              variant="ghost"
              disabled={voiding}
              onClick={() => {
                setConfirmingVoid(false);
                setVoidError(null);
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {sale.status === 'voided' && (
        <p className="rounded-2xl bg-surface p-4 text-sm text-on-surface-variant print:hidden">
          <Badge tone="danger" className="mr-2 capitalize">
            voided
          </Badge>
          This sale was voided; its stock has been returned. The record is kept as
          evidence.
        </p>
      )}

      {(sale.returns?.length ?? 0) > 0 && (
        <section
          aria-label="Returns"
          className="space-y-3 rounded-2xl bg-surface p-4 print:hidden"
        >
          <h2 className="text-sm font-semibold text-on-surface">Returns</h2>
          <ul className="space-y-3">
            {sale.returns?.map((saleReturn) => (
              <li
                key={saleReturn.id}
                className="rounded-xl bg-surface-container p-3 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-on-surface">
                    {saleReturn.document_number}
                  </span>
                  <span className="text-on-surface-variant">
                    {saleReturn.returned_on} · {saleReturn.refund_method}
                  </span>
                </div>
                <p className="mt-1 text-on-surface">
                  Refunded{' '}
                  <span className="font-semibold">
                    {formatMoney(saleReturn.refund_total, saleReturn.currency)}
                  </span>
                </p>
                {saleReturn.reason && (
                  <p className="mt-1 text-xs text-on-surface-variant">
                    {saleReturn.reason}
                  </p>
                )}
                <ul className="mt-2 space-y-1 text-xs text-on-surface-variant">
                  {saleReturn.lines?.map((line) => (
                    <li key={line.id}>
                      {line.description} × {line.quantity} —{' '}
                      {formatMoney(line.line_total, saleReturn.currency)}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <p className="text-xs text-on-surface-variant">
            A sale with recorded returns can no longer be voided; return the
            remaining lines instead.
          </p>
        </section>
      )}

      <SaleReceipt
        sale={sale}
        organizationName={activeOrganization.name}
        currency={sale.currency}
      />

      <p className="text-xs text-on-surface-variant print:hidden">
        A voided sale stays in the history forever; corrections never delete the
        record.
      </p>
    </div>
  );
}

export default function SaleDetailPage() {
  return (
    <div className="mx-auto w-full max-w-3xl p-4 sm:p-6">
      <Suspense
        fallback={
          <p className="text-sm text-on-surface-variant" aria-live="polite">
            Loading sale…
          </p>
        }
      >
        <SaleDetailContent />
      </Suspense>
    </div>
  );
}
