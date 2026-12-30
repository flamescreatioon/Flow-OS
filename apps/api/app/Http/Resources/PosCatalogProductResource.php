<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A catalogue entry as the POS terminal sees it: list price plus the
 * quantity available at the selling location. A non-stocked product or
 * service has no quantity to show.
 */
class PosCatalogProductResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'sku' => $this->sku,
            'barcode' => $this->barcode,
            'type' => $this->type?->value,
            'price' => $this->unitPrice()->toString(),
            'category' => new CategoryResource($this->whenLoaded('category')),
            'unit_of_measure' => new UnitOfMeasureResource($this->whenLoaded('unitOfMeasure')),
            'available_quantity' => $this->available_quantity,
        ];
    }
}
