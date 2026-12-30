<?php

namespace App\Application\Sales;

use App\Application\Audit\AuditLogger;
use App\Application\Documents\DocumentNumberService;
use App\Application\Inventory\StockMovementService;
use App\Domain\Sales\Services\SaleReturnCalculator;
use App\Domain\Shared\ValueObjects\Quantity;
use App\Enums\PaymentMethod;
use App\Enums\TaxMode;
use App\Models\Organization;
use App\Models\Product;
use App\Models\Sale;
use App\Models\SaleLine;
use App\Models\SaleReturn;
use App\Models\SaleReturnLine;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use LogicException;

/**
 * The sale return lifecycle (ADR 0041): recorded on creation, append-only.
 *
 * A return references a finalized sale and states, per sold line, how much
 * comes back. The server derives the remaining returnable quantity from the
 * return lines already recorded against the sale, prorates the refund from
 * the sold line snapshots, and records one return-category movement per
 * stocked line at the sale's location. The client never states a refund
 * amount. There is no update or delete path.
 */
final class SaleReturnService
{
    public function create(Organization $organization, Sale $sale, array $data, User $actor): SaleReturn
    {
        return DB::transaction(function () use ($organization, $sale, $data, $actor) {
            // Lock the sale so two concurrent returns cannot both consume the
            // same remaining quantity.
            $sale = Sale::query()->whereKey($sale->id)->lockForUpdate()->firstOrFail();

            if ($sale->organization_id !== $organization->id) {
                throw new LogicException('The sale does not belong to this organization.');
            }

            if ($sale->isVoided()) {
                throw new LogicException('A voided sale cannot be returned.');
            }

            if (! $sale->isFinalized()) {
                throw new LogicException('Only a finalized sale can be returned.');
            }

            $saleLines = $sale->lines()->orderBy('created_at')->orderBy('id')->get()->keyBy('id');

            $alreadyReturned = SaleReturnLine::query()
                ->where('organization_id', $organization->id)
                ->whereIn('sale_line_id', $saleLines->keys())
                ->get()
                ->groupBy('sale_line_id')
                ->map(fn ($rows) => (int) $rows->sum('quantity'));

            $prepared = $this->prepareLines($saleLines, $alreadyReturned, $data['lines']);

            $totals = SaleReturnCalculator::calculate(
                array_map(fn (array $line) => [
                    'sold_quantity' => $line['sale_line']->quantity(),
                    'returned_quantity' => $line['quantity'],
                    'discount' => $line['sale_line']->discount(),
                    'tax_amount' => $line['sale_line']->taxAmount(),
                    'line_total' => $line['sale_line']->lineTotal(),
                ], $prepared),
                $sale->tax_mode ?? TaxMode::Exclusive
            );

            $number = app(DocumentNumberService::class)->allocateNext($organization, DocumentNumberService::SALE_RETURN);

            $returnedAt = now();

            $refundMethod = isset($data['refund_method'])
                ? PaymentMethod::from($data['refund_method'])
                : $sale->payment_method;

            $return = SaleReturn::create([
                'organization_id' => $organization->id,
                'sale_id' => $sale->id,
                'return_number' => $number,
                'document_number' => app(DocumentNumberService::class)->render(DocumentNumberService::SALE_RETURN, $number),
                'status' => 'recorded',
                'refund_method' => $refundMethod->value,
                'currency' => $sale->currency,
                'subtotal' => $totals['subtotal']->value,
                'discount_total' => $totals['discount_total']->value,
                'tax_total' => $totals['tax_total']->value,
                'refund_total' => $totals['refund_total']->value,
                'reason' => $data['reason'] ?? null,
                'returned_on' => $returnedAt->format('Y-m-d'),
                'returned_at' => $returnedAt,
            ]);

            foreach ($prepared as $position => $line) {
                $movement = null;

                // A stocked line's stock comes back through a return
                // movement at the sale's location. It is not a correction of
                // the sale movement: a partial return must not consume the
                // one-correction-per-movement slot a void needs.
                if ($line['product']->tracksStock()) {
                    $movement = app(StockMovementService::class)->record($organization, [
                        'product_id' => $line['product']->id,
                        'location_id' => $sale->location_id,
                        'type' => 'return',
                        'quantity' => $line['quantity']->toString(),
                        // Returning stock that already moved is not new
                        // commercial activity, so an archived product may
                        // still come back.
                        'allow_archived_product' => true,
                        'reference' => $return->id,
                        'note' => 'Return '.$return->document_number.' of '.$sale->document_number,
                        'occurred_at' => $returnedAt,
                    ], $actor);
                }

                SaleReturnLine::create([
                    'organization_id' => $organization->id,
                    'sale_return_id' => $return->id,
                    'sale_line_id' => $line['sale_line']->id,
                    'product_id' => $line['sale_line']->product_id,
                    'description' => $line['sale_line']->description,
                    'quantity' => $line['quantity']->scaledValue(),
                    'unit_price' => $line['sale_line']->unit_price,
                    'discount' => $totals['lines'][$position]['discount']->value,
                    'tax_amount' => $totals['lines'][$position]['tax_amount']->value,
                    'line_total' => $totals['lines'][$position]['line_total']->value,
                    'stock_movement_id' => $movement?->id,
                ]);
            }

            app(AuditLogger::class)->record(
                $organization,
                $actor,
                'sales.return_recorded',
                'sale_return',
                $return->id,
                [
                    'organization_id' => $organization->id,
                    'sale_id' => $sale->id,
                    'document_number' => $return->document_number,
                    'sale_document_number' => $sale->document_number,
                    'line_count' => count($prepared),
                    'refund_total' => $totals['refund_total']->toString(),
                    'refund_method' => $refundMethod->value,
                ]
            );

            return $return->load(['lines', 'sale']);
        });
    }

    /**
     * Validate the requested lines against the sale and the returns already
     * recorded, and resolve each line's product.
     *
     * @param  Collection<string, SaleLine>  $saleLines
     * @param  Collection<string, int>  $alreadyReturned
     * @return array<int, array{sale_line: SaleLine, product: Product, quantity: Quantity}>
     */
    private function prepareLines($saleLines, $alreadyReturned, array $input): array
    {
        $prepared = [];
        $seen = [];

        foreach ($input as $row) {
            $saleLine = $saleLines->get($row['sale_line_id']);

            if (! $saleLine) {
                throw new LogicException('The line does not belong to this sale.');
            }

            if (isset($seen[$saleLine->id])) {
                throw new LogicException('A sale line may appear only once in a return.');
            }

            $seen[$saleLine->id] = true;

            $quantity = Quantity::parse($row['quantity']);

            if ($quantity->isNegative() || $quantity->isZero()) {
                throw new LogicException('A return line quantity must be a positive magnitude.');
            }

            $remaining = $saleLine->quantity()->subtract(
                Quantity::of((int) ($alreadyReturned[$saleLine->id] ?? 0))
            );

            if ($quantity->compare($remaining) > 0) {
                throw new LogicException('The returned quantity exceeds what remains of the sold line.');
            }

            $prepared[] = [
                'sale_line' => $saleLine,
                'product' => $saleLine->product,
                'quantity' => $quantity,
            ];
        }

        if ($prepared === []) {
            throw new LogicException('A return needs at least one line.');
        }

        return $prepared;
    }
}
