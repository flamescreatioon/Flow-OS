import {
  organizationPath,
  submitOperation,
  type SubmitContext,
  type SubmitOutcome,
} from '@/features/offline/submit-operation';
import type {
  RecordStockCountInput,
  RecordStockMovementInput,
  RecordStockTransferInput,
} from '@/features/inventory/service';
import type { StockMovement, StockTransfer } from '@/types';

/**
 * Inventory writes that survive a lost connection (ADR 0034, Phase 2).
 * See `features/offline/submit-operation.ts` for the shared behaviour.
 */

export type { SubmitContext, SubmitOutcome } from '@/features/offline/submit-operation';

export function submitStockMovement(
  context: SubmitContext,
  input: RecordStockMovementInput,
): Promise<SubmitOutcome<StockMovement>> {
  return submitOperation<StockMovement>(context, {
    kind: 'stock_movement',
    path: `${organizationPath(context.organizationId)}/stock-movements`,
    captureOccurredAt: true,
    payload: {
      product_id: input.product_id,
      location_id: input.location_id,
      type: input.type,
      quantity: input.quantity,
      unit_cost: input.unit_cost ?? null,
      reference: input.reference ?? null,
      note: input.note ?? null,
      corrects_movement_id: input.corrects_movement_id ?? null,
      occurred_at: input.occurred_at,
    },
  });
}

export function submitStockCount(
  context: SubmitContext,
  input: RecordStockCountInput,
): Promise<SubmitOutcome<StockMovement>> {
  return submitOperation<StockMovement>(context, {
    kind: 'stock_count',
    path: `${organizationPath(context.organizationId)}/stock-counts`,
    captureOccurredAt: true,
    payload: {
      product_id: input.product_id,
      location_id: input.location_id,
      counted_quantity: input.counted_quantity,
      reference: input.reference ?? null,
      note: input.note ?? null,
      occurred_at: input.occurred_at,
    },
  });
}

export function submitStockTransfer(
  context: SubmitContext,
  input: RecordStockTransferInput,
): Promise<SubmitOutcome<StockTransfer>> {
  return submitOperation<StockTransfer>(context, {
    kind: 'stock_transfer',
    path: `${organizationPath(context.organizationId)}/stock-transfers`,
    captureOccurredAt: true,
    payload: {
      product_id: input.product_id,
      from_location_id: input.from_location_id,
      to_location_id: input.to_location_id,
      quantity: input.quantity,
      reference: input.reference ?? null,
      note: input.note ?? null,
      occurred_at: input.occurred_at,
    },
  });
}
