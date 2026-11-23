<?php

namespace Tests\Unit\Domain;

use App\Domain\Inventory\Services\WeightedAverageCost;
use InvalidArgumentException;
use PHPUnit\Framework\TestCase;

class WeightedAverageCostTest extends TestCase
{
    public function test_a_first_costed_inbound_movement_becomes_the_average(): void
    {
        // Nothing stands behind the average yet, so the incoming cost is it.
        $this->assertSame(4500000, WeightedAverageCost::nextAverage(null, 0, 24000, 4500000));
    }

    public function test_a_non_positive_holding_resets_the_average_to_the_incoming_cost(): void
    {
        // The negative-stock policy: there is no holding to weigh against.
        $this->assertSame(3000000, WeightedAverageCost::nextAverage(4500000, 0, 1000, 3000000));
        $this->assertSame(3000000, WeightedAverageCost::nextAverage(4500000, -2000, 1000, 3000000));
    }

    public function test_a_second_inbound_movement_blends_the_holding_and_the_new_cost(): void
    {
        // 1.000 held at 2.0000 plus 1.000 received at 3.0000 -> 2.5000.
        $this->assertSame(
            25000,
            WeightedAverageCost::nextAverage(20000, 1000, 1000, 30000)
        );

        // 5.000 held at 1.2000 plus 15.000 received at 1.6000 -> 1.5000.
        $this->assertSame(
            15000,
            WeightedAverageCost::nextAverage(12000, 5000, 15000, 16000)
        );
    }

    public function test_the_blend_rounds_half_up_once_at_the_currency_scale(): void
    {
        // 1.000 at 1.0000 plus 1.000 at 1.0001 -> 1.00005 -> 1.0001.
        $this->assertSame(
            10001,
            WeightedAverageCost::nextAverage(10000, 1000, 1000, 10001)
        );

        // 1.000 at 1.0000 plus 1.000 at 1.0000 -> 1.0000, exact.
        $this->assertSame(
            10000,
            WeightedAverageCost::nextAverage(10000, 1000, 1000, 10000)
        );
    }

    public function test_a_negative_inbound_cost_is_rejected(): void
    {
        $this->expectException(InvalidArgumentException::class);

        WeightedAverageCost::nextAverage(10000, 1000, 1000, -1);
    }

    public function test_a_non_positive_inbound_quantity_is_rejected(): void
    {
        $this->expectException(InvalidArgumentException::class);

        WeightedAverageCost::nextAverage(10000, 1000, 0, 10000);
    }

    public function test_a_holding_is_valued_at_its_average(): void
    {
        // 12.500 at 1.6000 -> 20.0000.
        $this->assertSame(200000, WeightedAverageCost::holdingValue(12500, 16000));
    }

    public function test_an_unvalued_holding_has_no_value(): void
    {
        $this->assertNull(WeightedAverageCost::holdingValue(12500, null));
    }
}
