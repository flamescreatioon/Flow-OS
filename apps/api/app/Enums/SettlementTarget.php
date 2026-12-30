<?php

namespace App\Enums;

/**
 * The document families a payment allocation can settle (ADR 0045).
 *
 * The value is what `payment_allocations.allocatable_type` stores. The
 * discriminator is a curated list, not a mirror of the schema: a document
 * appears here only when settlement against it is defined.
 */
enum SettlementTarget: string
{
    case Sale = 'sale';

    case SaleReturn = 'sale_return';

    case Invoice = 'invoice';

    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
