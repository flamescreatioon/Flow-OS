'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { listSales } from '@/features/pos/service';
import { useActiveOrganization } from '@/features/organizations/active-organization-context';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Pagination } from '@/components/ui/pagination';
import { formatMoney } from '@/utils/money';
import type { Sale, SaleStatus } from '@/types';

const STATUS_TONES: Record<SaleStatus, BadgeTone> = {
  finalized: 'success',
  voided: 'danger',
};

const METHOD_LABELS: Record<string, string> = {
  cash: 'Cash',
  bank_transfer: 'Transfer',
  card: 'Card',
  other: 'Other',
};

export default function PosSalesHistoryPage() {
  const { activeOrganization } = useActiveOrganization();
  const organizationId = activeOrganization?.id;

  const [sales, setSales] = useState<Sale[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [status, setStatus] = useState<'' | SaleStatus>('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!organizationId) return;
    let cancelled = false;
    (async () => {
      try {
        const result = await listSales(organizationId, {
          status: status || undefined,
          page,
        });
        if (!cancelled) {
          setSales(result.data);
          setLastPage(result.last_page);
        }
      } catch {
        if (!cancelled) setLoadError('Unable to load the sales history.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [organizationId, status, page]);

  if (!activeOrganization) {
    return (
      <p className="p-8 text-sm text-on-surface-variant">
        No organization selected. Pick one in the workspace first.
      </p>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-on-surface">Sales</h1>
          <p className="mt-1 text-sm text-on-surface-variant">
            Completed counter sales for {activeOrganization.name}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="sales-status" className="text-sm text-on-surface-variant">
            Status
          </label>
          <select
            id="sales-status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as '' | SaleStatus);
              setPage(1);
            }}
            className="h-10 rounded-lg border border-gray-300 bg-surface px-3 text-sm text-on-surface"
          >
            <option value="">All</option>
            <option value="finalized">Finalized</option>
            <option value="voided">Voided</option>
          </select>
        </div>
      </header>

      {loadError && (
        <p role="alert" className="text-sm text-red-600">
          {loadError}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-on-surface-variant" aria-live="polite">
          Loading sales…
        </p>
      ) : sales.length === 0 ? (
        <p className="rounded-2xl bg-surface p-6 text-sm text-on-surface-variant">
          No sales yet. Completed sales appear here as soon as the till records them.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl bg-surface">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-on-surface-variant">
                <th scope="col" className="px-4 py-3 font-medium">Receipt</th>
                <th scope="col" className="px-4 py-3 font-medium">Date</th>
                <th scope="col" className="px-4 py-3 font-medium">Customer</th>
                <th scope="col" className="px-4 py-3 font-medium">Payment</th>
                <th scope="col" className="px-4 py-3 font-medium text-right">Total</th>
                <th scope="col" className="px-4 py-3 font-medium">Status</th>
                <th scope="col" className="px-4 py-3">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sales.map((sale) => (
                <tr key={sale.id} className="border-b border-gray-100 last:border-0">
                  <td className="px-4 py-3 font-medium text-on-surface">
                    {sale.document_number}
                  </td>
                  <td className="px-4 py-3 text-on-surface">{sale.sold_on}</td>
                  <td className="px-4 py-3 text-on-surface">
                    {sale.customer_name ?? 'Walk-in'}
                  </td>
                  <td className="px-4 py-3 text-on-surface">
                    {METHOD_LABELS[sale.payment_method] ?? sale.payment_method}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-on-surface">
                    {formatMoney(sale.grand_total, sale.currency)}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={STATUS_TONES[sale.status]} className="capitalize">
                      {sale.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/pos/sales/${sale.id}`}
                      className="inline-flex h-9 items-center rounded-full px-3 text-sm font-medium text-on-surface-variant transition-colors hover:bg-secondary-container"
                    >
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination currentPage={page} lastPage={lastPage} onPageChange={setPage} />
    </div>
  );
}
