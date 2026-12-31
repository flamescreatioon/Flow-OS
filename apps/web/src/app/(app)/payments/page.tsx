'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { listPayments, voidPayment } from '@/features/payments/service';
import { useActiveOrganization } from '@/features/organizations/active-organization-context';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Pagination } from '@/components/ui/pagination';
import { formatMoney } from '@/utils/money';
import type { PaginatedResponse, Payment, PaymentStatus } from '@/types';

const EMPTY_PAYMENTS: PaginatedResponse<Payment> = {
  data: [],
  current_page: 1,
  last_page: 1,
  per_page: 25,
  total: 0,
};

const STATUS_TONES: Record<PaymentStatus, BadgeTone> = {
  recorded: 'success',
  voided: 'warning',
};

export default function PaymentsPage() {
  const { activeOrganization } = useActiveOrganization();
  const organizationId = activeOrganization?.id;

  const [payments, setPayments] = useState<PaginatedResponse<Payment>>(EMPTY_PAYMENTS);
  const [directionFilter, setDirectionFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [rowBusy, setRowBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!organizationId) return;
    let cancelled = false;
    (async () => {
      try {
        const result = await listPayments(organizationId, {
          direction: directionFilter ? (directionFilter as 'in' | 'out') : undefined,
          status: statusFilter ? (statusFilter as PaymentStatus) : undefined,
          page,
        });
        if (!cancelled) setPayments(result);
      } catch {
        if (!cancelled) setLoadError('Unable to load payments. Please try again.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [organizationId, directionFilter, statusFilter, page]);

  async function voidRecorded(payment: Payment): Promise<void> {
    if (!organizationId) return;
    setRowError(null);
    setRowBusy(payment.id);
    try {
      const updated = await voidPayment(organizationId, payment.id);
      setPayments((current) => ({
        ...current,
        data: current.data.map((item) => (item.id === updated.id ? updated : item)),
      }));
    } catch {
      setRowError('Unable to void the payment. Please try again.');
    } finally {
      setRowBusy(null);
    }
  }

  if (!activeOrganization) {
    return (
      <p className="text-sm text-on-surface-variant">
        Select an organization to manage its payments.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-on-surface">Payments</h1>
          <p className="mt-1 text-sm text-on-surface-variant">
            Money received and paid out for {activeOrganization.name}. Payments
            settle documents by allocation; voiding keeps the record as evidence.
          </p>
        </div>
        <Link
          href="/payments/new"
          className="inline-flex h-10 items-center rounded-full bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-primary/90"
        >
          Record payment
        </Link>
      </header>

      <section aria-label="Payments" className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="payment-direction-filter">Direction</Label>
            <select
              id="payment-direction-filter"
              value={directionFilter}
              onChange={(event) => {
                setLoading(true);
                setPage(1);
                setDirectionFilter(event.target.value);
              }}
              className="h-10 rounded-lg border border-gray-300 bg-surface px-3 text-sm text-on-surface"
            >
              <option value="">All directions</option>
              <option value="in">Receipt (in)</option>
              <option value="out">Payout (out)</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="payment-status-filter">Status</Label>
            <select
              id="payment-status-filter"
              value={statusFilter}
              onChange={(event) => {
                setLoading(true);
                setPage(1);
                setStatusFilter(event.target.value);
              }}
              className="h-10 rounded-lg border border-gray-300 bg-surface px-3 text-sm text-on-surface"
            >
              <option value="">All statuses</option>
              <option value="recorded">Recorded</option>
              <option value="voided">Voided</option>
            </select>
          </div>
        </div>

        {loadError && (
          <p role="alert" className="text-sm text-red-600">
            {loadError}
          </p>
        )}
        {rowError && (
          <p role="alert" className="text-sm text-red-600">
            {rowError}
          </p>
        )}

        {loading ? (
          <p className="text-sm text-on-surface-variant" aria-live="polite">
            Loading payments…
          </p>
        ) : payments.data.length === 0 ? (
          <p className="text-sm text-on-surface-variant">
            No payments yet. Record the first one to settle a document.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl bg-surface">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-on-surface-variant">
                  <th scope="col" className="px-4 py-3 font-medium">Payment</th>
                  <th scope="col" className="px-4 py-3 font-medium">Direction</th>
                  <th scope="col" className="px-4 py-3 font-medium">Method</th>
                  <th scope="col" className="px-4 py-3 font-medium">Reference</th>
                  <th scope="col" className="px-4 py-3 font-medium">Paid on</th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">Amount</th>
                  <th scope="col" className="px-4 py-3 font-medium">Status</th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {payments.data.map((payment) => (
                  <tr key={payment.id} className="border-b border-gray-100 last:border-0">
                    <td className="px-4 py-3">
                      <p className="font-medium text-on-surface">{payment.document_number}</p>
                      <p className="text-xs text-on-surface-variant">
                        {payment.allocations?.length ?? 0} allocation
                        {(payment.allocations?.length ?? 0) === 1 ? '' : 's'}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={payment.direction === 'in' ? 'primary' : 'neutral'}>
                        {payment.direction === 'in' ? 'Receipt' : 'Payout'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 capitalize text-on-surface">
                      {payment.method.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-3 text-on-surface-variant">
                      {payment.reference ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-on-surface-variant">{payment.paid_on}</td>
                    <td className="px-4 py-3 text-right font-medium text-on-surface">
                      {formatMoney(payment.amount, payment.currency)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={STATUS_TONES[payment.status]}>{payment.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {payment.status === 'recorded' ? (
                        <Button
                          variant="secondary"
                          disabled={rowBusy === payment.id}
                          onClick={() => voidRecorded(payment)}
                        >
                          {rowBusy === payment.id ? 'Voiding…' : 'Void'}
                        </Button>
                      ) : (
                        <span className="text-xs text-on-surface-variant">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          currentPage={payments.current_page}
          lastPage={payments.last_page}
          disabled={loading}
          onPageChange={(next) => {
            setLoading(true);
            setPage(next);
          }}
        />
      </section>
    </div>
  );
}
