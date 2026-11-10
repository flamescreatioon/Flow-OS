<?php

namespace App\Domain\Sales\Services;

use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Domain\Invoicing\Services\InvoiceTotalsCalculator;
use App\Domain\Shared\ValueObjects\Quantity;
use App\Domain\Shared\ValueObjects\ScaledDecimal;
use App\Enums\TaxMode;

/**
 * The declared, exact sale calculation (ADR 0040).
 *
 * A POS sale shares the declared calculation of ADR 0036: per line
 * quantity x price -> gross -> discount -> tax -> line total, all in scaled
 * integers with half-up rounding applied once at the currency scale, and
 * document totals as sums of the rounded line values. This calculator
 * delegates to the shared implementation so the two documents can never
 * drift; extracting it to a neutral domain package waits for a third
 * consumer.
 */
final class SaleTotalsCalculator
{
    /**
     * @param  array<int, array{quantity: Quantity, unit_price: UnitPrice, discount: UnitPrice}>  $lines
     * @param  UnitPrice|null  $ratePercent  The tax rate as a percentage at the unit price scale, or null when tax is disabled.
     * @return array{
     *     lines: array<int, array{line_total: ScaledDecimal, tax_amount: ScaledDecimal}>,
     *     subtotal: ScaledDecimal,
     *     discount_total: ScaledDecimal,
     *     tax_total: ScaledDecimal,
     *     grand_total: ScaledDecimal
     * }
     */
    public static function calculate(array $lines, ?UnitPrice $ratePercent, TaxMode $mode): array
    {
        return InvoiceTotalsCalculator::calculate($lines, $ratePercent, $mode);
    }
}
