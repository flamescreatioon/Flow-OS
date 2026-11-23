<?php

namespace App\Application\Sales;

use App\Application\Audit\AuditLogger;
use App\Application\Documents\DocumentNumberService;
use App\Application\Inventory\StockMovementService;
use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Domain\Sales\Services\SaleTotalsCalculator;
use App\Domain\Shared\ValueObjects\Quantity;
use App\Domain\Shared\ValueObjects\ScaledDecimal;
use App\Enums\PaymentMethod;
use App\Enums\SaleStatus;
use App\Enums\TaxMode;
use App\Models\Customer;
use App\Models\InventoryLocation;
use App\Models\Organization;
use App\Models\Product;
use App\Models\Sale;
use App\Models\SaleLine;
use App\Models\TaxSetting;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use LogicException;

/**
 * The POS sale lifecycle (ADR 0040): finalized on creation, void terminal.
 *
 * Completing a sale writes the sale, its snapshot lines, and one
 * sale-category movement per stocked line in a single transaction. The unit
 * price of every line is resolved by the server from the catalogue; the
 * client states only the product, the quantity, and an optional discount.
 * The tender must cover the grand total and the difference is change.
 * Voiding records a correcting return movement against each line's original
 * movement, so the stock comes back exactly once. There is no update or
 * delete path.
 */
final class SaleService
{
    public function create(Organization $organization, array $data, User $actor): Sale
    {
        return DB::transaction(function () use ($organization, $data, $actor) {
            $customer = null;

            if (! empty($data['customer_id'])) {
                $customer = $this->resolveCustomer($organization, $data['customer_id']);
            }

            $location = $this->resolveLocation($organization, $data['location_id']);

            // Validate and price every line before anything is written, so a
            // bad line costs one query, not a rollback of half a sale.
            $lines = $this->prepareLines($organization, $data['lines']);

            // The tax snapshot comes from the organization's configuration
            // at sale time and is frozen onto the document.
            $settings = TaxSetting::query()->where('organization_id', $organization->id)->first();
            $rate = ($settings && $settings->tax_enabled && $settings->tax_rate_percent !== null)
                ? UnitPrice::of($settings->tax_rate_percent)
                : null;
            $mode = $settings?->tax_mode ?? TaxMode::Exclusive;

            $calculatorLines = array_map(fn (array $line) => [
                'quantity' => $line['quantity'],
                'unit_price' => $line['unit_price'],
                'discount' => $line['discount'],
            ], $lines);

            $totals = SaleTotalsCalculator::calculate($calculatorLines, $rate, $mode);

            // A POS sale is settled at the counter: one tender, no balance.
            // The change is the difference between what was handed over and
            // what was owed.
            $amountPaid = UnitPrice::parse($data['amount_paid']);

            if ($amountPaid->scaledValue() < $totals['grand_total']->value) {
                throw new LogicException('The amount paid must cover the grand total.');
            }

            $changeDue = ScaledDecimal::of(
                $amountPaid->scaledValue() - $totals['grand_total']->value,
                UnitPrice::SCALE
            );

            $paymentMethod = isset($data['payment_method'])
                ? PaymentMethod::from($data['payment_method'])
                : PaymentMethod::Cash;

            $number = app(DocumentNumberService::class)->allocateNext($organization, DocumentNumberService::SALE);

            $soldAt = now();

            $sale = Sale::create([
                'organization_id' => $organization->id,
                'customer_id' => $customer?->id,
                'customer_name' => $customer?->name,
                'cashier_id' => $actor->id,
                'location_id' => $location->id,
                'sale_number' => $number,
                'document_number' => app(DocumentNumberService::class)->render(DocumentNumberService::SALE, $number),
                'status' => SaleStatus::Finalized->value,
                'payment_method' => $paymentMethod->value,
                'currency' => $organization->currency,
                'subtotal' => $totals['subtotal']->value,
                'discount_total' => $totals['discount_total']->value,
                'tax_total' => $totals['tax_total']->value,
                'grand_total' => $totals['grand_total']->value,
                'amount_paid' => $amountPaid->scaledValue(),
                'change_due' => $changeDue->value,
                'tax_rate_percent' => $rate?->scaledValue(),
                'tax_mode' => $rate === null ? null : $mode->value,
                'sold_on' => $soldAt->format('Y-m-d'),
                'sold_at' => $soldAt,
                'note' => $data['note'] ?? null,
            ]);

            foreach ($lines as $line) {
                // The sale's stock effect is a movement recorded by
                // Inventory: a stocked product decrements, a non-stocked
                // product or service has no movement at all.
                $movement = null;

                if ($line['product']->tracksStock()) {
                    $movement = app(StockMovementService::class)->record($organization, [
                        'product_id' => $line['product']->id,
                        'location_id' => $location->id,
                        'type' => 'sale',
                        'quantity' => $line['quantity_string'],
                        'reference' => $sale->id,
                        'note' => 'Sale '.$sale->document_number,
                        'occurred_at' => $soldAt,
                    ], $actor);
                }

                SaleLine::create([
                    'organization_id' => $organization->id,
                    'sale_id' => $sale->id,
                    'product_id' => $line['product']->id,
                    'description' => $line['description'],
                    'quantity' => $line['quantity']->scaledValue(),
                    'unit_price' => $line['unit_price']->scaledValue(),
                    'discount' => $line['discount']->scaledValue(),
                    'tax_amount' => $totals['lines'][$line['index']]['tax_amount']->value,
                    'line_total' => $totals['lines'][$line['index']]['line_total']->value,
                    'stock_movement_id' => $movement?->id,
                ]);
            }

            app(AuditLogger::class)->record(
                $organization,
                $actor,
                'sales.sale_recorded',
                'sale',
                $sale->id,
                [
                    'organization_id' => $organization->id,
                    'document_number' => $sale->document_number,
                    'customer_id' => $customer?->id,
                    'location_id' => $location->id,
                    'line_count' => count($lines),
                    'grand_total' => $totals['grand_total']->toString(),
                    'change_due' => $changeDue->toString(),
                ]
            );

            return $sale->load(['lines', 'customer', 'cashier', 'location']);
        });
    }

    public function void(Organization $organization, Sale $sale, User $actor): Sale
    {
        if ($sale->organization_id !== $organization->id) {
            throw new LogicException('The sale does not belong to this organization.');
        }

        if ($sale->isVoided()) {
            throw new LogicException('The sale is already voided.');
        }

        // A void restores the whole sale. Once part of it has been returned,
        // voiding would restore that part twice, so the sale is closed to
        // void and the remaining lines are returned instead (ADR 0041).
        if ($sale->returns()->exists()) {
            throw new LogicException('A sale with recorded returns cannot be voided.');
        }

        return DB::transaction(function () use ($organization, $sale, $actor) {
            // Re-read the row under a lock so two concurrent voids cannot
            // both apply and neither can race a correction movement.
            $sale = Sale::query()->whereKey($sale->id)->lockForUpdate()->firstOrFail();

            if ($sale->organization_id !== $organization->id) {
                throw new LogicException('The sale does not belong to this organization.');
            }

            if ($sale->isVoided()) {
                throw new LogicException('The sale is already voided.');
            }

            if ($sale->returns()->exists()) {
                throw new LogicException('A sale with recorded returns cannot be voided.');
            }

            $lines = $sale->lines()->orderBy('created_at')->orderBy('id')->get()->all();

            foreach ($lines as $line) {
                // A non-stocked line has no movement, so there is nothing to
                // give back. A stocked line's stock returns through a
                // correcting return movement against the exact movement the
                // sale created; the engine enforces the opposite direction
                // and one correction per movement, so a double void cannot
                // double-restore even if the status check above ever raced.
                if ($line->stock_movement_id === null) {
                    continue;
                }

                app(StockMovementService::class)->record($organization, [
                    'product_id' => $line->product_id,
                    'location_id' => $sale->location_id,
                    'type' => 'return',
                    'quantity' => $line->quantity()->toString(),
                    'corrects_movement_id' => $line->stock_movement_id,
                    'reference' => $sale->id,
                    'note' => 'Voided sale '.$sale->document_number,
                    'occurred_at' => now(),
                ], $actor);
            }

            $sale->forceFill([
                'status' => SaleStatus::Voided->value,
                'voided_at' => now(),
            ])->save();

            app(AuditLogger::class)->record(
                $organization,
                $actor,
                'sales.sale_voided',
                'sale',
                $sale->id,
                [
                    'organization_id' => $organization->id,
                    'document_number' => $sale->document_number,
                    'line_count' => count($lines),
                    'grand_total' => $sale->grandTotal()->toString(),
                ]
            );

            return $sale->load(['lines', 'customer', 'cashier', 'location']);
        });
    }

    /**
     * Validate and price the sale lines. The unit price is the catalogue
     * list price at sale time; the client never states a price.
     *
     * @return array<int, array{index: int, product: Product, description: string, quantity: Quantity, unit_price: UnitPrice, discount: UnitPrice, quantity_string: string}>
     */
    private function prepareLines(Organization $organization, array $input): array
    {
        $lines = [];

        foreach ($input as $index => $row) {
            $product = $this->resolveProduct($organization, $row['product_id']);

            $quantity = Quantity::parse($row['quantity']);

            if ($quantity->isNegative() || $quantity->isZero()) {
                throw new LogicException('A sale line quantity must be a positive magnitude.');
            }

            $discount = isset($row['discount']) && $row['discount'] !== null
                ? UnitPrice::parse($row['discount'])
                : UnitPrice::of(0);

            if ($discount->isNegative()) {
                throw new LogicException('The discount must not be negative.');
            }

            $lines[] = [
                'index' => $index,
                'product' => $product,
                'description' => $product->name,
                'quantity' => $quantity,
                'unit_price' => $product->unitPrice(),
                'discount' => $discount,
                'quantity_string' => $row['quantity'],
            ];
        }

        if ($lines === []) {
            throw new LogicException('A sale needs at least one line.');
        }

        return $lines;
    }

    private function resolveCustomer(Organization $organization, string $id): Customer
    {
        $customer = Customer::query()->where('organization_id', $organization->id)->find($id);

        if (! $customer) {
            throw new LogicException('The customer does not belong to this organization.');
        }

        if ($customer->isArchived()) {
            throw new LogicException('An archived customer cannot be attached to a sale.');
        }

        return $customer;
    }

    private function resolveLocation(Organization $organization, string $id): InventoryLocation
    {
        $location = InventoryLocation::query()->where('organization_id', $organization->id)->find($id);

        if (! $location) {
            throw new LogicException('The location does not belong to this organization.');
        }

        if ($location->isArchived()) {
            throw new LogicException('An archived location cannot hold stock movements.');
        }

        return $location;
    }

    private function resolveProduct(Organization $organization, string $id): Product
    {
        $product = Product::query()->where('organization_id', $organization->id)->find($id);

        if (! $product) {
            throw new LogicException('The product does not belong to this organization.');
        }

        if ($product->isArchived()) {
            throw new LogicException('An archived product cannot be sold.');
        }

        return $product;
    }
}
