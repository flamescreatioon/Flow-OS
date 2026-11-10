<?php

namespace App\Application\Sales;

use App\Domain\Shared\ValueObjects\Quantity;
use App\Models\InventoryLocation;
use App\Models\Organization;
use App\Models\Product;
use App\Models\StockBalance;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use LogicException;

/**
 * The read-only POS terminal catalog (ADR 0040).
 *
 * One query gives the sell screen what it needs: the live catalogue entries
 * with their list price and the quantity currently available at the selling
 * location. Stock is displayed, never enforced here — negative stock is
 * permitted by the movement engine's documented default.
 */
final class PosCatalogService
{
    public function list(Organization $organization, array $filters): LengthAwarePaginator
    {
        $location = InventoryLocation::query()
            ->where('organization_id', $organization->id)
            ->find($filters['location_id']);

        if (! $location) {
            throw new LogicException('The location does not belong to this organization.');
        }

        if ($location->isArchived()) {
            throw new LogicException('An archived location cannot sell stock.');
        }

        $query = Product::query()
            ->where('organization_id', $organization->id)
            ->whereNull('archived_at')
            ->with(['category', 'unitOfMeasure'])
            ->orderBy('name')
            ->orderBy('id');

        if (! empty($filters['search'])) {
            // A barcode is a search term like any other: a scanner types the
            // code and the term narrows the page to the scanned product.
            $query->search($filters['search'], ['name', 'sku', 'barcode']);
        }

        if (! empty($filters['category_id'])) {
            $query->where('category_id', $filters['category_id']);
        }

        $products = $query->paginate((int) ($filters['per_page'] ?? 25));

        $balances = StockBalance::query()
            ->where('organization_id', $organization->id)
            ->where('location_id', $location->id)
            ->whereIn('product_id', $products->getCollection()->pluck('id'))
            ->pluck('quantity', 'product_id');

        $products->getCollection()->transform(function (Product $product) use ($balances) {
            // A stocked product shows what is on hand at the selling
            // location; a non-stocked product or service has no stock to
            // show.
            $product->setAttribute('available_quantity', $product->tracksStock()
                ? Quantity::of($balances->get($product->id, 0))->toString()
                : null);

            return $product;
        });

        return $products;
    }
}
