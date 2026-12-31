'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useActiveOrganization } from '@/features/organizations/active-organization-context';
import { PaymentForm } from '@/features/payments/payment-form';
import { Card, CardTitle } from '@/components/ui/card';
import type { Payment } from '@/types';

export default function NewPaymentPage() {
  const { activeOrganization } = useActiveOrganization();
  const [recorded, setRecorded] = useState<Payment | null>(null);

  if (!activeOrganization) {
    return (
      <p className="text-sm text-on-surface-variant">
        Select an organization to record payments.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-on-surface">Record a payment</h1>
        <p className="mt-1 text-sm text-on-surface-variant">
          Settle a sale or invoice with money received, or pay out a sale return
          or supplier goods receipt for {activeOrganization.name}.
        </p>
      </header>

      {recorded && (
        <div className="rounded-2xl bg-primary-container p-4" aria-live="polite">
          <p className="text-sm font-medium text-on-primary-container">
            {recorded.document_number} was recorded.
          </p>
          <Link
            href="/payments"
            className="mt-2 inline-flex h-9 items-center rounded-full bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-primary/90"
          >
            Back to payments
          </Link>
        </div>
      )}

      <Card className="max-w-2xl">
        <CardTitle>Payment</CardTitle>
        <div className="mt-4">
          <PaymentForm
            organizationId={activeOrganization.id}
            onCreated={(payment) => setRecorded(payment)}
          />
        </div>
      </Card>
    </div>
  );
}
