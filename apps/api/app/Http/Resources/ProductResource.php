<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProductResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'organization_id' => $this->organization_id,
            'name' => $this->name,
            'description' => $this->description,
            'sku' => $this->sku,
            'barcode' => $this->barcode,
            'type' => $this->type?->value,
            // Exact decimal string. The value is authoritative in the
            // organization currency.
            'price' => $this->unitPrice()->toString(),
            'tax_code' => $this->tax_code,
            // A stock policy, expressed as a quantity string, or null when the
            // product is not watched for low stock.
            'reorder_point' => $this->reorderPoint()?->toString(),
            'unit_of_measure' => new UnitOfMeasureResource($this->whenLoaded('unitOfMeasure')),
            'category' => new CategoryResource($this->whenLoaded('category')),
            'archived_at' => $this->archived_at?->toISOString(),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
