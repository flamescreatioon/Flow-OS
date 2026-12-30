<?php

namespace Tests\Unit\Domain;

use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Domain\Sales\Services\SaleTotalsCalculator;
use App\Domain\Shared\ValueObjects\Quantity;
use App\Enums\TaxMode;
use InvalidArgumentException;
use PHPUnit\Framework\TestCase;

/**
 * A sale shares the declared calculation of ADR 0036, so these vectors are
 * the shared money vectors: the same inputs must produce the same outputs
 * as the invoicing calculator.
 */
class SaleTotalsCalculatorTest extends TestCase
{
    /**
     * @return array<int, array{quantity: Quantity, unit_price: UnitPrice, discount: UnitPrice}>
     */
    private function lines(array $rows): array
    {
        return array_map(fn (array $row) => [
            'quantity' => Quantity::parse($row[0]),
            'unit_price' => UnitPrice::parse($row[1]),
            'discount' => isset($row[2]) ? UnitPrice::parse($row[2]) : UnitPrice::of(0),
        ], $rows);
    }

    public function test_a_tax_free_sale_totals_the_line_amounts(): void
    {
        $result = SaleTotalsCalculator::calculate(
            $this->lines([
                ['2.500', '10.0000'],
                ['1.000', '15.0000', '5.0000'],
            ]),
            null,
            TaxMode::Exclusive
        );

        $this->assertSame('25.0000', $result['lines'][0]['line_total']->toString());
        $this->assertSame('0.0000', $result['lines'][0]['tax_amount']->toString());
        $this->assertSame('10.0000', $result['lines'][1]['line_total']->toString());
        $this->assertSame('35.0000', $result['subtotal']->toString());
        $this->assertSame('5.0000', $result['discount_total']->toString());
        $this->assertSame('0.0000', $result['tax_total']->toString());
        $this->assertSame('35.0000', $result['grand_total']->toString());
    }

    public function test_an_exclusive_rate_adds_tax_on_top(): void
    {
        // 2 x 1500.0000 = 3000.0000; tax 7.5% = 225.0000; grand = 3225.0000.
        $result = SaleTotalsCalculator::calculate(
            $this->lines([['2.000', '1500.0000']]),
            UnitPrice::parse('7.5'),
            TaxMode::Exclusive
        );

        $this->assertSame('3000.0000', $result['lines'][0]['line_total']->toString());
        $this->assertSame('225.0000', $result['lines'][0]['tax_amount']->toString());
        $this->assertSame('3000.0000', $result['subtotal']->toString());
        $this->assertSame('225.0000', $result['tax_total']->toString());
        $this->assertSame('3225.0000', $result['grand_total']->toString());
    }

    public function test_an_inclusive_rate_extracts_tax_from_the_stated_price(): void
    {
        // 1075.0000 stated with 7.5% inclusive: tax = 1075 x 7.5/107.5 = 75.0000.
        $result = SaleTotalsCalculator::calculate(
            $this->lines([['1.000', '1075.0000']]),
            UnitPrice::parse('7.5'),
            TaxMode::Inclusive
        );

        $this->assertSame('1075.0000', $result['lines'][0]['line_total']->toString());
        $this->assertSame('75.0000', $result['lines'][0]['tax_amount']->toString());
        $this->assertSame('1000.0000', $result['subtotal']->toString());
        $this->assertSame('75.0000', $result['tax_total']->toString());
        $this->assertSame('1075.0000', $result['grand_total']->toString());
    }

    public function test_a_discount_may_not_exceed_the_line_amount(): void
    {
        $this->expectException(InvalidArgumentException::class);

        SaleTotalsCalculator::calculate(
            $this->lines([['1.000', '10.0000', '11.0000']]),
            null,
            TaxMode::Exclusive
        );
    }
}
