'use client';

import { useEffect, useState } from 'react';
import { fieldError, toFormErrors, type FormErrors } from '@/features/auth/form-errors';
import {
  createPayment,
  listSettleableDocuments,
  type CreatePaymentInput,
} from '@/features/payments/service';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { isCanonicalDecimal } from '@/utils/decimal';
import { formatMoney } from '@/utils/money';
import type {
  Payment,
  PaymentDirection,
  PaymentMethod,
  SettleableDocument,
} from '@/types';

const DIRECTIONS: Array<{ value: PaymentDirection; label: string }> = [
  { value: 'in', label: 'Receipt (money in)' },
  { value: 'out', label: 'Payout (money out)' },
];

const METHODS: Array<{ value: PaymentMethod; label: string }> = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'card', label: 'Card' },
  { value: 'other', label: 'Other' },
];

const TARGET_LABELS: Record<string, string> = {
  sale: 'Sale',
  invoice: 'Invoice',
  sale_return: 'Sale return',
  goods_receipt: 'Goods receipt',
};

interface PaymentFormProps {
  organizationId: string;
  onCreated: (payment: Payment) => void;
}

export function PaymentForm({ organizationId, onCreated }: PaymentFormProps) {
  const [direction, setDirection] = useState<PaymentDirection>('in');
  const [documents, setDocuments] = useState<SettleableDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [documentId, setDocumentId] = useState('');
  const [amount, setAmount] = useState<string>('');
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({ form: null, fields: {} });
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await listSettleableDocuments(organizationId, direction);
        if (!cancelled) {
          setDocuments(rows);
          setLoadError(null);
        }
      } catch {
        if (!cancelled) {
          setDocuments([]);
          setLoadError('Unable to load documents to settle. Please try again.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [organizationId, direction]);

  const selectedDocument = documents.find((document) => document.id === documentId) ?? null;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const data = new FormData(event.currentTarget);

    if (!selectedDocument) {
      setErrors({ form: null, fields: { document: ['Choose a document to settle.'] } });
      return;
    }

    const amountValue = String(data.get('amount') ?? '').trim();
    if (!isCanonicalDecimal(amountValue, 4)) {
      setErrors({
        form: null,
        fields: { amount: ['Enter an amount with at most 4 decimal places, e.g. 1500.50.'] },
      });
      return;
    }

    const method = String(data.get('method') ?? 'cash') as PaymentMethod;
    const reference = String(data.get('reference') ?? '').trim() || null;
    const paidOn = String(data.get('paid_on') ?? '').trim();
    const note = String(data.get('note') ?? '').trim() || null;

    const input: CreatePaymentInput = {
      direction,
      method,
      allocations: [
        { type: selectedDocument.type, id: selectedDocument.id, amount: amountValue },
      ],
      reference,
      paid_on: paidOn || undefined,
      note,
    };

    setPending(true);
    setErrors({ form: null, fields: {} });
    try {
      const payment = await createPayment(organizationId, input);
      onCreated(payment);
      event.currentTarget.reset();
      setDocumentId('');
      setAmount('');
    } catch (caught) {
      setErrors(toFormErrors(caught));
    } finally {
      setPending(false);
    }
  }

  const amountError =
    fieldError(errors, 'amount') ??
    fieldError(errors, 'allocations.0.amount') ??
    fieldError(errors, 'allocations');
  const documentError =
    fieldError(errors, 'document') ??
    fieldError(errors, 'allocations.0.id') ??
    fieldError(errors, 'allocations.0.type');

  return (
    <form onSubmit={onSubmit} className="space-y-4" aria-label="Record payment">
      {errors.form ? (
        <p role="alert" className="text-sm text-red-600">
          {errors.form}
        </p>
      ) : null}
      {loadError ? (
        <p role="alert" className="text-sm text-red-600">
          {loadError}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor="payment-direction">Direction</Label>
          <select
            id="payment-direction"
            name="direction"
            value={direction}
            onChange={(event) => {
              setDirection(event.target.value as PaymentDirection);
              setLoading(true);
              setDocuments([]);
              setDocumentId('');
              setAmount('');
            }}
            className="h-10 w-full rounded-lg border border-gray-300 bg-surface px-3 text-sm text-on-surface"
          >
            {DIRECTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="payment-method">Method</Label>
          <select
            id="payment-method"
            name="method"
            defaultValue="cash"
            className="h-10 w-full rounded-lg border border-gray-300 bg-surface px-3 text-sm text-on-surface"
          >
            {METHODS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-1">
        <Label htmlFor="payment-document">Document</Label>
        <select
          id="payment-document"
          name="document"
          value={documentId}
          onChange={(event) => {
            setDocumentId(event.target.value);
            const chosen = documents.find((document) => document.id === event.target.value);
            if (chosen) setAmount(chosen.outstanding);
          }}
          disabled={loading}
          className="h-10 w-full rounded-lg border border-gray-300 bg-surface px-3 text-sm text-on-surface"
        >
          <option value="">
            {loading
              ? 'Loading documents…'
              : documents.length === 0
                ? 'No unsettled documents'
                : 'Choose a document'}
          </option>
          {documents.map((document) => (
            <option key={document.id} value={document.id}>
              {document.document_number} · {TARGET_LABELS[document.type] ?? document.type}
              {document.counterparty_name ? ` · ${document.counterparty_name}` : ''} · owed{' '}
              {formatMoney(document.outstanding, document.currency)}
            </option>
          ))}
        </select>
        <p className="text-xs text-on-surface-variant">
          Only documents with an unsettled balance are listed.
        </p>
        {documentError ? <p className="text-sm text-red-600">{documentError}</p> : null}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor="payment-amount">Amount</Label>
          <Input
            id="payment-amount"
            name="amount"
            required
            inputMode="decimal"
            placeholder="1500.50"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
          <p className="text-xs text-on-surface-variant">Exact decimal, at most 4 places.</p>
          {amountError ? <p className="text-sm text-red-600">{amountError}</p> : null}
        </div>
        <div className="space-y-1">
          <Label htmlFor="payment-paid-on">Paid on (optional)</Label>
          <Input id="payment-paid-on" name="paid_on" type="date" />
          <p className="text-xs text-on-surface-variant">Defaults to today.</p>
        </div>
      </div>

      <div className="space-y-1">
        <Label htmlFor="payment-reference">Reference (optional)</Label>
        <Input id="payment-reference" name="reference" maxLength={100} placeholder="Transfer ref" />
      </div>

      <div className="space-y-1">
        <Label htmlFor="payment-note">Note (optional)</Label>
        <Input id="payment-note" name="note" maxLength={500} />
      </div>

      <Button type="submit" disabled={pending || loading || !selectedDocument}>
        {pending ? 'Recording…' : 'Record payment'}
      </Button>
    </form>
  );
}
