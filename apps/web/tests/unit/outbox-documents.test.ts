import { ApiError } from '@/lib/api';
import { createMemoryAdapter } from '@/lib/outbox/adapter';
import { createOutboxRuntime, setOutboxRuntime } from '@/lib/outbox/runtime';
import type { OutboxEntry } from '@/lib/outbox/types';
import { submitGoodsReceipt } from '@/features/purchasing/outbox-writes';
import {
  submitInvoiceIssue,
  submitInvoiceSend,
  submitInvoiceVoid,
} from '@/features/invoicing/outbox-writes';

const CREATED_AT = '2026-12-07T10:00:00.000Z';
const context = { organizationId: 'org-1', userId: 'user-1' };

function installRuntime(options: {
  send?: (entry: OutboxEntry) => Promise<unknown>;
  isOnline?: () => boolean;
} = {}) {
  const send = jest.fn(options.send ?? (() => Promise.resolve({ id: 'result-1' })));
  const runtime = createOutboxRuntime({
    adapter: createMemoryAdapter(),
    send,
    now: () => Date.parse(CREATED_AT),
    isOnline: options.isOnline ?? (() => true),
  });
  setOutboxRuntime(runtime);
  return { runtime, send };
}

const receiptInput = {
  supplier_id: 'supplier-1',
  location_id: 'location-1',
  received_on: '2026-12-07',
  note: null,
  lines: [{ product_id: 'product-1', quantity: '10', unit_cost: '1500.0000' }],
};

describe('goods receipts through the outbox', () => {
  afterEach(() => setOutboxRuntime(null));

  it('posts to the goods-receipts endpoint and returns the receipt', async () => {
    const { send } = installRuntime({ send: () => Promise.resolve({ id: 'receipt-1' }) });

    const outcome = await submitGoodsReceipt(context, receiptInput);

    expect(outcome.kind).toBe('applied');
    if (outcome.kind !== 'applied') throw new Error('expected applied');
    expect(outcome.data).toEqual({ id: 'receipt-1' });
    expect(send.mock.calls[0][0].path).toBe('/organizations/org-1/goods-receipts');
    expect(send.mock.calls[0][0].kind).toBe('goods_receipt');
  });

  it('sends the lines unchanged so the server computes the totals', async () => {
    const { send } = installRuntime();

    await submitGoodsReceipt(context, receiptInput);

    expect(send.mock.calls[0][0].payload).toEqual({
      supplier_id: 'supplier-1',
      location_id: 'location-1',
      received_on: '2026-12-07',
      note: null,
      lines: [{ product_id: 'product-1', quantity: '10', unit_cost: '1500.0000' }],
    });
  });

  it('queues a receipt recorded while offline', async () => {
    const { runtime, send } = installRuntime({ isOnline: () => false });

    const outcome = await submitGoodsReceipt(context, receiptInput);

    expect(outcome.kind).toBe('queued');
    expect(send).not.toHaveBeenCalled();
    const [entry] = await runtime.store.list('org-1');
    expect(entry.status).toBe('pending');
    expect(entry.kind).toBe('goods_receipt');
  });

  it('raises a rejected receipt with its field errors', async () => {
    installRuntime({
      send: () =>
        Promise.reject(
          new ApiError(422, 'VALIDATION_ERROR', 'The receipt is invalid.', {
            'lines.0.quantity': ['The quantity must be greater than zero.'],
          }),
        ),
    });

    await expect(submitGoodsReceipt(context, receiptInput)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      fieldErrors: { 'lines.0.quantity': ['The quantity must be greater than zero.'] },
    });
  });
});

describe('invoice actions through the outbox', () => {
  afterEach(() => setOutboxRuntime(null));

  it('issues an invoice', async () => {
    const { send } = installRuntime({ send: () => Promise.resolve({ id: 'invoice-1', status: 'issued' }) });

    const outcome = await submitInvoiceIssue(context, 'invoice-1');

    expect(outcome.kind).toBe('applied');
    expect(send.mock.calls[0][0].path).toBe('/organizations/org-1/invoices/invoice-1/issue');
    expect(send.mock.calls[0][0].kind).toBe('invoice_issue');
    expect(send.mock.calls[0][0].payload).toEqual({});
  });

  it('voids an invoice', async () => {
    const { send } = installRuntime();

    await submitInvoiceVoid(context, 'invoice-1');

    expect(send.mock.calls[0][0].path).toBe('/organizations/org-1/invoices/invoice-1/void');
    expect(send.mock.calls[0][0].kind).toBe('invoice_void');
  });

  it('sends an invoice on a channel with an optional recipient', async () => {
    const { send } = installRuntime();

    await submitInvoiceSend(context, 'invoice-1', 'whatsapp', '+2348000000000');

    expect(send.mock.calls[0][0].path).toBe('/organizations/org-1/invoices/invoice-1/send');
    expect(send.mock.calls[0][0].payload).toEqual({
      channel: 'whatsapp',
      recipient: '+2348000000000',
    });
  });

  it('queues an issue while offline so billing is not blocked', async () => {
    const { runtime, send } = installRuntime({ isOnline: () => false });

    const outcome = await submitInvoiceIssue(context, 'invoice-1');

    expect(outcome.kind).toBe('queued');
    expect(send).not.toHaveBeenCalled();
    const [entry] = await runtime.store.list('org-1');
    expect(entry.kind).toBe('invoice_issue');
  });

  it('keeps invoice actions in submission order', async () => {
    const { runtime } = installRuntime({ isOnline: () => false });

    await submitInvoiceIssue(context, 'invoice-1');
    await submitInvoiceVoid(context, 'invoice-1');

    const entries = await runtime.store.list('org-1');
    expect(entries.map((entry) => entry.kind)).toEqual(['invoice_issue', 'invoice_void']);
  });
});
