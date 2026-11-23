<?php

namespace App\Domain\Inventory\Services;

use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Domain\Shared\Services\DecimalMath;
use App\Domain\Shared\ValueObjects\Quantity;
use InvalidArgumentException;

/**
 * The weighted-average cost rules for inventory valuation.
 *
 * These rules are pure. They take the current average, the quantity held
 * before an inbound movement, and the movement's costed quantity, and return
 * the next average. They read and write no record; the movement service
 * applies them inside the same transaction that records the movement.
 *
 * The decision (recorded in docs/domain/inventory-domain.md): inventory is
 * valued at a per-product weighted average of the costs stated on inbound
 * movements. Outbound movements, transfers, counts and corrections consume
 * stock at the standing average and never move it.
 */
final class WeightedAverageCost
{
    /**
     * The weighted average after a costed inbound movement.
     *
     * Inputs are scaled integers: the average and the unit cost at the unit
     * price scale, the quantities at the quantity scale. When nothing usable
     * stands behind the average — no valuation yet, or a non-positive holding,
     * which is the documented negative-stock reset — the incoming cost becomes
     * the average.
     *
     * @param  int|null  $currentAverage  scaled at {@see UnitPrice::SCALE}, or null when never valued
     * @param  int  $onHand  scaled at {@see Quantity::SCALE}, before the movement
     * @param  int  $inboundQuantity  scaled at {@see Quantity::SCALE}, strictly positive
     * @param  int  $inboundUnitCost  scaled at {@see UnitPrice::SCALE}, not negative
     */
    public static function nextAverage(
        ?int $currentAverage,
        int $onHand,
        int $inboundQuantity,
        int $inboundUnitCost
    ): int {
        if ($inboundQuantity <= 0) {
            throw new InvalidArgumentException('Only an inbound movement can move the average.');
        }

        if ($inboundUnitCost < 0) {
            throw new InvalidArgumentException('The inbound unit cost must not be negative.');
        }

        if ($onHand <= 0 || $currentAverage === null) {
            return $inboundUnitCost;
        }

        // Average (scale 4) x quantity (scale 3) is value at scale 7; the
        // total cost divided by the total quantity (scale 3) returns to the
        // unit price scale, rounded half-up once.
        $totalCost = DecimalMath::multiplyExact($currentAverage, $onHand)
            + DecimalMath::multiplyExact($inboundUnitCost, $inboundQuantity);

        return DecimalMath::divideRoundHalfUp($totalCost, $onHand + $inboundQuantity);
    }

    /**
     * The value of a holding at its average: quantity (scale 3) x average
     * (scale 4) rounded once to the unit price scale. A non-positive holding
     * contributes its signed value; an unvalued product contributes nothing.
     */
    public static function holdingValue(int $onHand, ?int $average): ?int
    {
        if ($average === null) {
            return null;
        }

        return DecimalMath::multiplyRoundHalfUp(
            $onHand,
            $average,
            Quantity::SCALE,
            UnitPrice::SCALE,
            UnitPrice::SCALE
        );
    }
}
