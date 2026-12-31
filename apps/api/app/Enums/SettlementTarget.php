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

    /**
     * A goods receipt records what the business owes a supplier for goods
     * received. A payout (`out`) settles it (ADR 0046).
     */
    case GoodsReceipt = 'goods_receipt';

    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
