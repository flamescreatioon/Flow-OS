<?php

namespace App\Application\Inventory;

use App\Enums\ProductType;
use App\Models\Organization;
use App\Models\Product;
use App\Models\StockBalance;
use App\Models\StockMovement;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

/**
 * The low-stock read model.
 *
 * A product is low when its organization-wide quantity on hand is below the
 * reorder point it carries. The reorder point is a policy, not a stock
 * quantity: the quantity is still the sum of the movement ledger, and this
 * service writes nothing.
 *
 * A product with no balances has zero on hand, so it is reported as low as
 * soon as it is watched. A product without a reorder point is never watched.
 */
final class LowStockService
{
    public function list(Organization $organization, array $filters = []): LengthAwarePaginator
    {
        // The most recent cost recorded against a movement is the best
        // available estimate for restocking. It is derived history, never a
        // catalogue field.
        $lastCost = StockMovement::query()
            ->select('unit_cost')
            ->whereColumn('stock_movements.product_id', 'products.id')
            ->whereNotNull('unit_cost')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(1);

        return $this->query($organization)
            ->with(['unitOfMeasure', 'category'])
            ->withSum('stockBalances as on_hand', 'quantity')
            ->addSelect(['last_unit_cost' => $lastCost])
            ->orderBy('name')
            ->orderBy('id')
            ->paginate((int) ($filters['per_page'] ?? 25));
    }

    public function count(Organization $organization): int
    {
        return $this->query($organization)->count();
    }

    /**
     * Products whose organization-wide quantity on hand is below their
     * reorder point. The comparison runs in SQL so pagination stays correct
     * for an organization with more products than one page.
     */
    private function query(Organization $organization): Builder
    {
        $onHand = StockBalance::query()
            ->selectRaw('coalesce(sum(stock_balances.quantity), 0)')
            ->whereColumn('stock_balances.product_id', 'products.id')
            ->where('stock_balances.organization_id', $organization->id);

        return Product::query()
            ->where('products.organization_id', $organization->id)
            ->whereNull('products.archived_at')
            // Only a stocked product has a quantity at all, so only a stocked
            // product can be low on it.
            ->where('products.type', ProductType::Stocked->value)
            ->whereNotNull('products.reorder_point')
            ->whereRaw('('.$onHand->toSql().') < products.reorder_point', $onHand->getBindings());
    }
}
