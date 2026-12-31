import { api } from '@/lib/api';
import { toPaginated } from '@/utils/pagination';
import type {
  ApiResponse,
  PaginatedResponse,
  Payment,
  PaymentDirection,
  PaymentMethod,
  PaymentStatus,
  SettleableDocument,
  SettlementTarget,
} from '@/types';

export interface ListPaymentsParams {
  direction?: PaymentDirection;
  status?: PaymentStatus;
  page?: number;
  perPage?: number;
}

export interface PaymentAllocationInput {
  type: SettlementTarget;
  id: string;
  amount: string;
}

export interface CreatePaymentInput {
  direction?: PaymentDirection;
  method?: PaymentMethod;
  allocations: PaymentAllocationInput[];
  customer_id?: string | null;
  supplier_id?: string | null;
  reference?: string | null;
  paid_on?: string;
  note?: string | null;
}

function organizationPath(organizationId: string): string {
  return `/organizations/${organizationId}`;
}

function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const encoded = search.toString();
  return encoded ? `?${encoded}` : '';
}

export async function listPayments(
  organizationId: string,
  params: ListPaymentsParams = {},
): Promise<PaginatedResponse<Payment>> {
  return toPaginated(
    await api.get<PaginatedResponse<Payment>>(
      `${organizationPath(organizationId)}/payments${query({
        direction: params.direction,
        status: params.status,
        page: params.page,
        per_page: params.perPage,
      })}`,
    ),
  );
}

export async function listSettleableDocuments(
  organizationId: string,
  direction: PaymentDirection,
): Promise<SettleableDocument[]> {
  const body = await api.get<{ data: SettleableDocument[] }>(
    `${organizationPath(organizationId)}/payments/settleable${query({ direction })}`,
  );
  return body.data;
}

export async function createPayment(
  organizationId: string,
  input: CreatePaymentInput,
  idempotencyKey: string = newIdempotencyKey(),
): Promise<Payment> {
  const body = await api.post<ApiResponse<Payment>>(
    `${organizationPath(organizationId)}/payments`,
    input,
    { 'Idempotency-Key': idempotencyKey },
  );
  return body.data;
}

export async function voidPayment(
  organizationId: string,
  paymentId: string,
  idempotencyKey: string = newIdempotencyKey(),
): Promise<Payment> {
  const body = await api.post<ApiResponse<Payment>>(
    `${organizationPath(organizationId)}/payments/${paymentId}/void`,
    {},
    { 'Idempotency-Key': idempotencyKey },
  );
  return body.data;
}

/**
 * A fresh key per write. Repeating a submission with the same key replays
 * the original response instead of recording the payment twice.
 */
export function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `key-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
