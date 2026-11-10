import { api } from '@/lib/api';
import { toPaginated } from '@/utils/pagination';
import type {
  ApiResponse,
  PaginatedResponse,
  PaymentMethod,
  PosCatalogProduct,
  Sale,
  SaleReturn,
  SaleStatus,
} from '@/types';

export interface ListPosCatalogParams {
  locationId: string;
  search?: string;
  categoryId?: string;
  page?: number;
  perPage?: number;
}

export interface SaleLineInput {
  product_id: string;
  quantity: string;
  discount?: string | null;
}

export interface CreateSaleInput {
  location_id: string;
  customer_id?: string | null;
  lines: SaleLineInput[];
  payment_method?: PaymentMethod;
  amount_paid: string;
  note?: string | null;
}

export interface ListSalesParams {
  status?: SaleStatus;
  paymentMethod?: PaymentMethod;
  soldOn?: string;
  page?: number;
  perPage?: number;
}

export interface SaleReturnLineInput {
  sale_line_id: string;
  quantity: string;
}

export interface CreateSaleReturnInput {
  lines: SaleReturnLineInput[];
  refund_method?: PaymentMethod;
  reason?: string | null;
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

export async function listPosCatalog(
  organizationId: string,
  params: ListPosCatalogParams,
): Promise<PaginatedResponse<PosCatalogProduct>> {
  return toPaginated(
    await api.get<PaginatedResponse<PosCatalogProduct>>(
      `${organizationPath(organizationId)}/pos/catalog${query({
        location_id: params.locationId,
        search: params.search,
        category_id: params.categoryId,
        page: params.page,
        per_page: params.perPage,
      })}`,
    ),
  );
}

export async function listSales(
  organizationId: string,
  params: ListSalesParams = {},
): Promise<PaginatedResponse<Sale>> {
  return toPaginated(
    await api.get<PaginatedResponse<Sale>>(
      `${organizationPath(organizationId)}/sales${query({
        status: params.status,
        payment_method: params.paymentMethod,
        sold_on: params.soldOn,
        page: params.page,
        per_page: params.perPage,
      })}`,
    ),
  );
}

export async function getSale(organizationId: string, saleId: string): Promise<Sale> {
  const body = await api.get<ApiResponse<Sale>>(
    `${organizationPath(organizationId)}/sales/${saleId}`,
  );
  return body.data;
}

export async function createSale(
  organizationId: string,
  input: CreateSaleInput,
  idempotencyKey: string = newIdempotencyKey(),
): Promise<Sale> {
  const body = await api.post<ApiResponse<Sale>>(
    `${organizationPath(organizationId)}/sales`,
    input,
    { 'Idempotency-Key': idempotencyKey },
  );
  return body.data;
}

export async function voidSale(
  organizationId: string,
  saleId: string,
  idempotencyKey: string = newIdempotencyKey(),
): Promise<Sale> {
  const body = await api.post<ApiResponse<Sale>>(
    `${organizationPath(organizationId)}/sales/${saleId}/void`,
    {},
    { 'Idempotency-Key': idempotencyKey },
  );
  return body.data;
}

export async function listSaleReturns(
  organizationId: string,
  saleId: string,
): Promise<SaleReturn[]> {
  const body = await api.get<ApiResponse<SaleReturn[]>>(
    `${organizationPath(organizationId)}/sales/${saleId}/returns`,
  );
  return body.data;
}

export async function createSaleReturn(
  organizationId: string,
  saleId: string,
  input: CreateSaleReturnInput,
  idempotencyKey: string = newIdempotencyKey(),
): Promise<SaleReturn> {
  const body = await api.post<ApiResponse<SaleReturn>>(
    `${organizationPath(organizationId)}/sales/${saleId}/returns`,
    input,
    { 'Idempotency-Key': idempotencyKey },
  );
  return body.data;
}

/**
 * A fresh key per write. Repeating a submission with the same key replays
 * the original response instead of selling twice.
 */
export function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `key-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
