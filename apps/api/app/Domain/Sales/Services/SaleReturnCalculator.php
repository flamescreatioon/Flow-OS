<?php

namespace App\Domain\Sales\Services;

use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Domain\Shared\ValueObjects\Quantity;
use App\Domain\Shared\ValueObjects\ScaledDecimal;
use App\Enums\TaxMode;
use InvalidArgumentException;

/**
 * The declared refund calculation for a sale return (ADR 0041).
 *
 * A return refunds the proportional share of what was sold: a line returned
 * in full reproduces the sold line values exactly, and a partial return
 * refunds the returned quantity's share with the ordinary half-up rounding
 * applied once at the unit price scale. The discount and tax snapshots are
 * prorated by the same quantity ratio, so a full return can never refund more
 * than was charged.
 *
 * The tax mode is inherited from the sale: inclusive tax sits inside the
 * refunded line totals, exclusive tax is added on top of them.
 */
final class SaleReturnCalculator
{
    /**
     * @param  array<int, array{sold_quantity: Quantity, returned_quantity: Quantity, discount: UnitPrice, tax_amount: UnitPrice, line_total: UnitPrice}>  $lines
     * @return array{
     *     lines: array<int, array{discount: ScaledDecimal, tax_amount: ScaledDecimal, line_total: ScaledDecimal}>,
     *     subtotal: ScaledDecimal,
     *     discount_total: ScaledDecimal,
     *     tax_total: ScaledDecimal,
     *     refund_total: ScaledDecimal
     * }
     */
    public static function calculate(array $lines, TaxMode $mode): array
    {
        $scale = UnitPrice::SCALE;

        $result = [];
        $lineTotalSum = 0;
        $discountTotal = 0;
        $taxTotal = 0;

        foreach ($lines as $index => $line) {
            $sold = $line['sold_quantity']->scaledValue();
            $returned = $line['returned_quantity']->scaledValue();

            if ($sold <= 0) {
                throw new InvalidArgumentException('A sold quantity must be positive.');
            }

            if ($returned <= 0 || $returned > $sold) {
                throw new InvalidArgumentException('A returned quantity must be between zero and the sold quantity.');
            }

            $discount = self::prorate($line['discount']->scaledValue(), $returned, $sold);
            $tax = self::prorate($line['tax_amount']->scaledValue(), $returned, $sold);
            $lineTotal = self::prorate($line['line_total']->scaledValue(), $returned, $sold);

            $lineTotalSum += $lineTotal;
            $discountTotal += $discount;
            $taxTotal += $tax;

            $result[$index] = [
                'discount' => ScaledDecimal::of($discount, $scale),
                'tax_amount' => ScaledDecimal::of($tax, $scale),
                'line_total' => ScaledDecimal::of($lineTotal, $scale),
            ];
        }

        // Mirror the sale calculation: exclusive tax is refunded on top of
        // the line totals, inclusive tax is already inside them.
        if ($mode === TaxMode::Inclusive) {
            $refundTotal = $lineTotalSum;
            $subtotal = $lineTotalSum - $taxTotal;
        } else {
            $subtotal = $lineTotalSum;
            $refundTotal = $lineTotalSum + $taxTotal;
        }

        return [
            'lines' => $result,
            'subtotal' => ScaledDecimal::of($subtotal, $scale),
            'discount_total' => ScaledDecimal::of($discountTotal, $scale),
            'tax_total' => ScaledDecimal::of($taxTotal, $scale),
            'refund_total' => ScaledDecimal::of($refundTotal, $scale),
        ];
    }

    /**
     * amount x part / whole, half-up at the integer unit.
     *
     * The decomposition keeps every intermediate inside the range of the
     * original amount: q x part is at most amount (because part <= whole),
     * and the remainder term stays below whole.
     */
    private static function prorate(int $amount, int $part, int $whole): int
    {
        $quotient = intdiv($amount, $whole);
        $remainder = $amount % $whole;

        $fraction = intdiv($remainder * $part * 2 + $whole, 2 * $whole);

        return $quotient * $part + $fraction;
    }
}
