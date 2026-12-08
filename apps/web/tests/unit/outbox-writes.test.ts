import { ApiError } from '@/lib/api';
import { createMemoryAdapter } from '@/lib/outbox/adapter';
import { createOutboxRuntime, setOutboxRuntime, type OutboxRuntime } from '@/lib/outbox/runtime';
import { isUuidV7 } from '@/lib/uuid';
import type { OutboxEntry } from '@/lib/outbox/types';
import {
  submitStockCount,
  submitStockMovement,
  submitStockTransfer,
} from '@/features/inventory/outbox-writes';

const CREATED_AT = '2026-12-07T10:00:00.000Z';
const context = { organizationId: 'org-1', userId: 'user-1' };

const movementInput = {
  product_id: 'product-1',
  location_id: 'location-1',
  type: 'receipt' as const,
  quantity: '12.5',
  unit_cost: null,
  reference: null,
  note: null,
  corrects_movement_id: null,
};

function installRuntime(options: {
  send?: (entry: OutboxEntry) => Promise<unknown>;
  isOnline?: () => boolean;
} = {}): { runtime: OutboxRuntime; send: jest.Mock<Promise<unknown>, [OutboxEntry]> } {
  const send = jest.fn(options.send ?? (() => Promise.resolve({ id: 'movement-1' })));
  const runtime = createOutboxRuntime({
    adapter: createMemoryAdapter(),
    send,
    now: () => Date.parse(CREATED_AT),
    isOnline: options.isOnline ?? (() => true),
  });
  setOutboxRuntime(runtime);
  return { runtime, send };
}

describe('inventory writes through the outbox', () => {
  afterEach(() => {
    setOutboxRuntime(null);
    jest.useRealTimers();
  });

  it('returns the server result when the write is confirmed immediately', async () => {
    const { send } = installRuntime({ send: () => Promise.resolve({ id: 'movement-1' }) });

    const outcome = await submitStockMovement(context, movementInput);

    expect(outcome.kind).toBe('applied');
    if (outcome.kind !== 'applied') throw new Error('expected applied');
    expect(outcome.data).toEqual({ id: 'movement-1' });
    expect(isUuidV7(outcome.operationId)).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('sends the operation ID as the idempotency key', async () => {
    const { send } = installRuntime({ send: () => Promise.resolve({ id: 'movement-1' }) });

    const outcome = await submitStockMovement(context, movementInput);
    const entry = send.mock.calls[0][0];

    expect(entry.operation_id).toBe(outcome.operationId);
    expect(entry.path).toBe('/organizations/org-1/stock-movements');
  });

  it('queues the write while offline instead of failing the form', async () => {
    const { runtime, send } = installRuntime({ isOnline: () => false });

    const outcome = await submitStockMovement(context, movementInput);

    expect(outcome.kind).toBe('queued');
    expect(send).not.toHaveBeenCalled();
    const [entry] = await runtime.store.list('org-1');
    expect(entry.status).toBe('pending');
    expect(entry.kind).toBe('stock_movement');
  });

  it('queues the write when the connection drops mid-request', async () => {
    installRuntime({ send: () => Promise.reject(new TypeError('Failed to fetch')) });

    const outcome = await submitStockMovement(context, movementInput);

    expect(outcome.kind).toBe('queued');
  });

  it('records the business date once, at capture time', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(CREATED_AT));
    const { send, runtime } = installRuntime({ isOnline: () => false });

    await submitStockMovement(context, movementInput);

    const [entry] = await runtime.store.list('org-1');
    expect(entry.payload.occurred_at).toBe(CREATED_AT);
    expect(send).not.toHaveBeenCalled();
  });

  it('keeps a caller-supplied business date', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-07T12:00:00.000Z'));
    const { runtime } = installRuntime({ isOnline: () => false });

    await submitStockMovement(context, {
      ...movementInput,
      occurred_at: '2026-12-06T08:30:00.000Z',
    });

    const [entry] = await runtime.store.list('org-1');
    expect(entry.payload.occurred_at).toBe('2026-12-06T08:30:00.000Z');
  });

  it('replays a byte-identical payload on retry', async () => {
    let clock = Date.parse(CREATED_AT);
    const send = jest
      .fn<Promise<unknown>, [OutboxEntry]>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({ id: 'movement-1' });
    const runtime = createOutboxRuntime({
      adapter: createMemoryAdapter(),
      send,
      now: () => clock,
      isOnline: () => true,
    });
    setOutboxRuntime(runtime);
    await submitStockMovement(context, movementInput);

    // Jump past the backoff window without changing the captured payload.
    clock += 10 * 60 * 1000;
    const [entry] = await runtime.store.list('org-1');
    await runtime.dispatcher.flush('org-1');

    const firstBody = JSON.stringify(send.mock.calls[0][0].payload);
    const secondBody = JSON.stringify(send.mock.calls[1][0].payload);
    expect(secondBody).toBe(firstBody);
    expect(send.mock.calls[1][0].operation_id).toBe(entry.operation_id);
    expect((await runtime.store.get(entry.operation_id))?.status).toBe('applied');
  });

  it('raises a validation rejection with its field errors', async () => {
    installRuntime({
      send: () =>
        Promise.reject(
          new ApiError(422, 'VALIDATION_ERROR', 'The quantity is invalid.', {
            quantity: ['A movement quantity must not be zero.'],
          }),
        ),
    });

    await expect(submitStockMovement(context, movementInput)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      fieldErrors: { quantity: ['A movement quantity must not be zero.'] },
    });
  });

  it('queues, rather than throws, when the session expired', async () => {
    installRuntime({
      send: () => Promise.reject(new ApiError(401, 'UNAUTHENTICATED', 'Unauthenticated.')),
    });

    const outcome = await submitStockMovement(context, movementInput);

    expect(outcome.kind).toBe('queued');
  });

  it('submits a count against the count endpoint', async () => {
    const { send } = installRuntime({ send: () => Promise.resolve({ id: 'count-1' }) });

    const outcome = await submitStockCount(context, {
      product_id: 'product-1',
      location_id: 'location-1',
      counted_quantity: '40',
    });

    expect(outcome.kind).toBe('applied');
    expect(send.mock.calls[0][0].path).toBe('/organizations/org-1/stock-counts');
    expect(send.mock.calls[0][0].kind).toBe('stock_count');
  });

  it('submits a transfer as one operation', async () => {
    const { send } = installRuntime({ send: () => Promise.resolve({ outbound: {}, inbound: {} }) });

    const outcome = await submitStockTransfer(context, {
      product_id: 'product-1',
      from_location_id: 'location-1',
      to_location_id: 'location-2',
      quantity: '3',
    });

    expect(outcome.kind).toBe('applied');
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].path).toBe('/organizations/org-1/stock-transfers');
    expect(send.mock.calls[0][0].payload).toMatchObject({
      from_location_id: 'location-1',
      to_location_id: 'location-2',
    });
  });

  it('scopes queued work to the organization that captured it', async () => {
    const { runtime } = installRuntime({ isOnline: () => false });

    await submitStockMovement(context, movementInput);

    expect(await runtime.store.list('org-1')).toHaveLength(1);
    expect(await runtime.store.list('org-2')).toHaveLength(0);
  });
});
