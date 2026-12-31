<?php

namespace App\Enums;

/**
 * The resource families a client can pull (ADR 0044).
 *
 * This is a curated list, not a mirror of the schema: a resource appears here
 * only when a client can actually apply its changes. The value is what the
 * change log stores and what the pull endpoint filters on.
 */
enum SyncResource: string
{
    case Product = 'product';

    case Category = 'category';

    case UnitOfMeasure = 'unit_of_measure';

    case InventoryLocation = 'inventory_location';

    case Supplier = 'supplier';

    case Customer = 'customer';

    case GoodsReceipt = 'goods_receipt';

    case Invoice = 'invoice';

    case TaxSettings = 'tax_settings';

    case Payment = 'payment';

    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
