'use client';

import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  createSaleReturn,
  newIdempotencyKey,
} from '@/features/pos/service';
import { estimateReturnRefund } from '@/features/pos/sale-display-totals';
import { ApiError } from '@/lib/api';
import { formatDecimalString } from '@/utils/decimal';
import { formatMoney } from '@/utils/money';
import type { PaymentMethod, Sale, SaleReturn } from '@/types';

const REFUND_METHODS: Array<{ value: PaymentMethod; label: string }> = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'bank_transfer', label: 'Transfer' },
  { value: 'other', label: 'Other' },
];

interface ReturnableLine {
  id: string;
  description: string;
  soldQuantity: string;
  remaining: number;
  unitPrice: string;
  lineTotal: string;
  taxAmount: string;
}

function returnedQuantityFor(sale: Sale, saleLineId: string): number {
  return (sale.returns ?? [])
    .flatMap((saleReturn) => saleReturn.lines ?? [])
    .filter((line) => line.sale_line_id === saleLineId)
    .reduce((sum, line) => sum + Number(line.quantity), 0);
}

/**
 * The return form on a sale's detail page (ADR 0041).
 *
 * The operator states, per sold line, how much comes back and how the money
 * was refunded. The refund total on screen is a display estimate; the server
 * prorates and records the authoritative amount.
 */
export function SaleReturnForm({
  organizationId,
  sale,
  currency,
  onRecorded,
  onCancel,
}: {
  organizationId: string;
  sale: Sale;
  currency: string;
  onRecorded: (created: SaleReturn) => void;
  onCancel: () => void;
}) {
  const returnableLines: ReturnableLine[] = (sale.lines ?? [])
    .map((line) => ({
      id: line.id,
      description: line.description,
      soldQuantity: line.quantity,
      remaining: Number(line.quantity) - returnedQuantityFor(sale, line.id),
      unitPrice: line.unit_price,
      lineTotal: line.line_total,
      taxAmount: line.tax_amount,
    }))
    .filter((line) => line.remaining > 0);

  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [refundMethod, setRefundMethod] = useState<PaymentMethod>(sale.payment_method);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Reuse the key across a retry so a network hiccup cannot record two
  // returns for the same lines.
  const idempotencyKey = useRef<string>(newIdempotencyKey());

  const selected = returnableLines.filter(
    (line) => Number(quantities[line.id] ?? 0) > 0,
  );

  const estimate =
    selected.length > 0
      ? estimateReturnRefund(
          selected.map((line) => ({
            soldQuantity: line.soldQuantity,
            returnedQuantity: quantities[line.id],
            lineTotal: line.lineTotal,
            taxAmount: line.taxAmount,
          })),
          sale.tax_mode ?? 'exclusive',
        )
      : null;

  const setQuantity = (line: ReturnableLine, value: string) => {
    const parsed = Number(value);
    const clamped =
      Number.isFinite(parsed) && parsed > line.remaining
        ? String(line.remaining)
        : value;
    setQuantities((current) => ({ ...current, [line.id]: clamped }));
  };

  const submit = async () => {
    if (selected.length === 0 || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = await createSaleReturn(
        organizationId,
        sale.id,
        {
          lines: selected.map((line) => ({
            sale_line_id: line.id,
            quantity: quantities[line.id],
          })),
          refund_method: refundMethod,
          reason: reason.trim() || null,
        },
        idempotencyKey.current,
      );
      onRecorded(created);
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : 'Unable to record the return.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl bg-surface p-4 print:hidden">
      <p className="text-sm font-semibold text-on-surface">Return items</p>

      {returnableLines.length === 0 ? (
        <p className="text-sm text-on-surface-variant">
          Every line on this sale has already been returned.
        </p>
      ) : (
        <ul className="space-y-3">
          {returnableLines.map((line) => (
            <li key={line.id} className="rounded-xl bg-surface-container p-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-on-surface">
                    {line.description}
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    {formatMoney(line.unitPrice, currency)} each ·{' '}
                    {formatDecimalString(String(line.remaining))} of{' '}
                    {formatDecimalString(line.soldQuantity)} returnable
                  </p>
                </div>
                <div className="w-28">
                  <Label htmlFor={`return-${line.id}`} className="sr-only">
                    Quantity of {line.description} to return
                  </Label>
                  <Input
                    id={`return-${line.id}`}
                    type="number"
                    min="0"
                    max={line.remaining}
                    step="any"
                    inputMode="decimal"
                    value={quantities[line.id] ?? ''}
                    placeholder="0"
                    onChange={(event) => setQuantity(line, event.target.value)}
                    className="h-9 text-right"
                  />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {returnableLines.length > 0 && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="return-refund-method" className="text-xs text-on-surface-variant">
                Refund method
              </Label>
              <select
                id="return-refund-method"
                value={refundMethod}
                onChange={(event) => setRefundMethod(event.target.value as PaymentMethod)}
                className="h-10 w-full rounded-lg border border-gray-300 bg-surface px-3 text-sm text-on-surface"
              >
                {REFUND_METHODS.map((method) => (
                  <option key={method.value} value={method.value}>
                    {method.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="return-reason" className="text-xs text-on-surface-variant">
                Reason (optional)
              </Label>
              <Input
                id="return-reason"
                value={reason}
                maxLength={500}
                onChange={(event) => setReason(event.target.value)}
                className="h-10"
              />
            </div>
          </div>

          <p className="text-sm text-on-surface">
            Estimated refund:{' '}
            <span className="font-semibold">
              {estimate ? formatMoney(estimate.refundTotal, currency) : '—'}
            </span>
            <span className="ml-2 text-xs text-on-surface-variant">
              The server records the exact amount.
            </span>
          </p>

          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}

          <div className="flex gap-2">
            <Button
              disabled={selected.length === 0 || submitting}
              onClick={() => void submit()}
            >
              {submitting ? 'Recording…' : 'Record return'}
            </Button>
            <Button variant="ghost" disabled={submitting} onClick={onCancel}>
              Cancel
            </Button>
          </div>
        </>
      )}
    </div>
  );
}