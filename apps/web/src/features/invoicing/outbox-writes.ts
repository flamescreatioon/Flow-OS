import {
  organizationPath,
  submitOperation,
  type SubmitContext,
  type SubmitOutcome,
} from '@/features/offline/submit-operation';
import type { Invoice, NotificationDelivery } from '@/types';

/**
 * Invoice lifecycle actions that the server already treats as idempotent
 * (issue, void, send). Draft creation and editing stay online-only: a draft is
 * freely editable, so queueing it would only create a stale copy to reconcile.
 *
 * Issuing is the one that matters offline — it allocates the document number
 * and freezes the snapshot, and an operator who cannot issue cannot bill.
 */
export function submitInvoiceIssue(
  context: SubmitContext,
  invoiceId: string,
): Promise<SubmitOutcome<Invoice>> {
  return submitOperation<Invoice>(context, {
    kind: 'invoice_issue',
    path: `${organizationPath(context.organizationId)}/invoices/${invoiceId}/issue`,
    payload: {},
  });
}

export function submitInvoiceVoid(
  context: SubmitContext,
  invoiceId: string,
): Promise<SubmitOutcome<Invoice>> {
  return submitOperation<Invoice>(context, {
    kind: 'invoice_void',
    path: `${organizationPath(context.organizationId)}/invoices/${invoiceId}/void`,
    payload: {},
  });
}

export function submitInvoiceSend(
  context: SubmitContext,
  invoiceId: string,
  channel: 'email' | 'sms' | 'whatsapp',
  recipient?: string,
): Promise<SubmitOutcome<NotificationDelivery>> {
  return submitOperation<NotificationDelivery>(context, {
    kind: 'invoice_send',
    path: `${organizationPath(context.organizationId)}/invoices/${invoiceId}/send`,
    payload: { channel, recipient: recipient || null },
  });
}
