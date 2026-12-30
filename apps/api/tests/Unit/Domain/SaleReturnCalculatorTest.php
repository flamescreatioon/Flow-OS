<?php

namespace Tests\Unit\Domain;

use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Domain\Sales\Services\SaleReturnCalculator;
use App\Domain\Shared\ValueObjects\Quantity;
use App\Enums\TaxMode;
use InvalidArgumentException;
use PHPUnit\Framework\TestCase;

class SaleReturnCalculatorTest extends TestCase
{
    /**
     * @return array<int, array{sold_quantity: Quantity, returned_quantity: Quantity, discount: UnitPrice, tax_amount: UnitPrice, line_total: UnitPrice}>
     */
    private function lines(array $rows): array
    {
        return array_map(fn (array $row) => [
            'sold_quantity' => Quantity::parse($row[0]),
            'returned_quantity' => Quantity::parse($row[1]),
            'discount' => UnitPrice::parse($row[2] ?? '0'),
            'tax_amount' => UnitPrice::parse($row[3] ?? '0'),
            'line_total' => UnitPrice::parse($row[4]),
        ], $rows);
    }

    public function test_a_full_return_reproduces_the_sold_values_exactly(): void
    {
        $result = SaleReturnCalculator::calculate(
            $this->lines([['2.500', '2.500', '0', '1.8750', '25.0000']]),
            TaxMode::Exclusive
        );

        $this->assertSame('25.0000', $result['lines'][0]['line_total']->toString());
        $this->assertSame('1.8750', $result['lines'][0]['tax_amount']->toString());
        $this->assertSame('25.0000', $result['subtotal']->toString());
        $this->assertSame('1.8750', $result['tax_total']->toString());
        $this->assertSame('26.8750', $result['refund_total']->toString());
    }

    public function test_a_partial_return_refunds_the_proportional_share(): void
    {
        // One of three units: a third of 30.0000 and of 2.2500 tax.
        $result = SaleReturnCalculator::calculate(
            $this->lines([['3.000', '1.000', '0', '2.2500', '30.0000']]),
            TaxMode::Exclusive
        );

        $this->assertSame('10.0000', $result['lines'][0]['line_total']->toString());
        $this->assertSame('0.7500', $result['lines'][0]['tax_amount']->toString());
        $this->assertSame('10.7500', $result['refund_total']->toString());
    }

    public function test_a_partial_return_prorates_the_discount(): void
    {
        // Half of a discounted line: half the 5.0000 discount comes back.
        $result = SaleReturnCalculator::calculate(
            $this->lines([['2.000', '1.000', '5.0000', '0', '15.0000']]),
            TaxMode::Exclusive
        );

        $this->assertSame('2.5000', $result['lines'][0]['discount']->toString());
        $this->assertSame('7.5000', $result['lines'][0]['line_total']->toString());
        $this->assertSame('2.5000', $result['discount_total']->toString());
        $this->assertSame('7.5000', $result['refund_total']->toString());
    }

    public function test_inclusive_tax_stays_inside_the_refunded_line_total(): void
    {
        $result = SaleReturnCalculator::calculate(
            $this->lines([['1.000', '1.000', '0', '75.0000', '1075.0000']]),
            TaxMode::Inclusive
        );

        $this->assertSame('1075.0000', $result['refund_total']->toString());
        $this->assertSame('1000.0000', $result['subtotal']->toString());
        $this->assertSame('75.0000', $result['tax_total']->toString());
    }

    public function test_a_partial_share_rounds_half_up_once(): void
    {
        // A third of 10.0000 is 3.3333... and rounds to 3.3333.
        $result = SaleReturnCalculator::calculate(
            $this->lines([['3.000', '1.000', '0', '0', '10.0000']]),
            TaxMode::Exclusive
        );

        $this->assertSame('3.3333', $result['lines'][0]['line_total']->toString());
    }

    public function test_a_return_may_not_exceed_the_sold_quantity(): void
    {
        $this->expectException(InvalidArgumentException::class);

        SaleReturnCalculator::calculate(
            $this->lines([['1.000', '2.000', '0', '0', '10.0000']]),
            TaxMode::Exclusive
        );
    }

    public function test_a_return_must_be_positive(): void
    {
        $this->expectException(InvalidArgumentException::class);

        SaleReturnCalculator::calculate(
            $this->lines([['1.000', '0.000', '0', '0', '10.0000']]),
            TaxMode::Exclusive
        );
    }
}
