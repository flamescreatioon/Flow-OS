import {
  organizationPath,
  submitOperation,
  type SubmitContext,
  type SubmitOutcome,
} from '@/features/offline/submit-operation';
import type { RecordGoodsReceiptInput } from '@/features/purchasing/service';
import type { GoodsReceipt } from '@/types';

/**
 * A goods receipt is finalized on creation and moves stock, so it is queued
 * like the inventory writes: the operator can record a delivery while the
 * connection is down and the receipt lands once, with its stock movements,
 * when it syncs (ADR 0034 Phase 2).
 */
export function submitGoodsReceipt(
  context: SubmitContext,
  input: RecordGoodsReceiptInput,
): Promise<SubmitOutcome<GoodsReceipt>> {
  return submitOperation<GoodsReceipt>(context, {
    kind: 'goods_receipt',
    path: `${organizationPath(context.organizationId)}/goods-receipts`,
    payload: {
      supplier_id: input.supplier_id ?? null,
      location_id: input.location_id,
      received_on: input.received_on ?? null,
      note: input.note ?? null,
      lines: input.lines.map((line) => ({
        product_id: line.product_id,
        quantity: line.quantity,
        unit_cost: line.unit_cost,
      })),
    },
  });
}
