<?php

namespace App\Http\Resources;

use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Domain\Shared\ValueObjects\Quantity;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A watched product reported below its reorder point. Quantities are exact
 * decimal strings; the shortfall is the quantity needed to reach the reorder
 * point, not to reach zero.
 */
class LowStockProductResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $onHand = (int) ($this->on_hand ?? 0);
        $reorderPoint = (int) $this->reorder_point;

        return [
            'id' => $this->id,
            'name' => $this->name,
            'sku' => $this->sku,
            'barcode' => $this->barcode,
            'unit_of_measure' => new UnitOfMeasureResource($this->whenLoaded('unitOfMeasure')),
            'category' => new CategoryResource($this->whenLoaded('category')),
            'quantity' => Quantity::of($onHand)->toString(),
            'reorder_point' => Quantity::of($reorderPoint)->toString(),
            'shortfall' => Quantity::of($reorderPoint - $onHand)->toString(),
            // The best available restocking estimate. Null until a movement
            // has recorded a cost for this product.
            'last_unit_cost' => $this->last_unit_cost === null
                ? null
                : UnitPrice::of((int) $this->last_unit_cost)->toString(),
        ];
    }
}
