<?php

namespace App\Http\Resources;

use App\Domain\Catalogue\ValueObjects\UnitPrice;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SaleReturnResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'organization_id' => $this->organization_id,
            'sale_id' => $this->sale_id,
            'return_number' => $this->return_number,
            'document_number' => $this->document_number,
            'status' => $this->status,
            'refund_method' => $this->refund_method?->value,
            'currency' => $this->currency,
            'subtotal' => UnitPrice::of($this->subtotal)->toString(),
            'discount_total' => UnitPrice::of($this->discount_total)->toString(),
            'tax_total' => UnitPrice::of($this->tax_total)->toString(),
            'refund_total' => UnitPrice::of($this->refund_total)->toString(),
            'reason' => $this->reason,
            'returned_on' => $this->returned_on?->format('Y-m-d'),
            'returned_at' => $this->returned_at?->toISOString(),
            'lines' => SaleReturnLineResource::collection($this->whenLoaded('lines')),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
