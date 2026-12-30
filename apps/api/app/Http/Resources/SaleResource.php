<?php

namespace App\Http\Resources;

use App\Domain\Catalogue\ValueObjects\UnitPrice;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SaleResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'organization_id' => $this->organization_id,
            'customer_id' => $this->customer_id,
            'customer_name' => $this->customer_name,
            'cashier_id' => $this->cashier_id,
            // A minimal display shape on purpose: the sale history needs the
            // counter operator's name, not the user record.
            'cashier' => $this->whenLoaded('cashier', fn () => $this->cashier === null ? null : [
                'id' => $this->cashier->id,
                'name' => $this->cashier->name,
            ]),
            'location_id' => $this->location_id,
            'location' => new InventoryLocationResource($this->whenLoaded('location')),
            'sale_number' => $this->sale_number,
            'document_number' => $this->document_number,
            'status' => $this->status?->value,
            'voided_at' => $this->voided_at?->toISOString(),
            'payment_method' => $this->payment_method?->value,
            'currency' => $this->currency,
            // The tax snapshot at sale time; null when tax is disabled.
            'tax_rate_percent' => $this->tax_rate_percent === null
                ? null
                : UnitPrice::of($this->tax_rate_percent)->toString(),
            'tax_mode' => $this->tax_mode?->value,
            'subtotal' => UnitPrice::of($this->subtotal)->toString(),
            'discount_total' => UnitPrice::of($this->discount_total)->toString(),
            'tax_total' => UnitPrice::of($this->tax_total)->toString(),
            'grand_total' => UnitPrice::of($this->grand_total)->toString(),
            'amount_paid' => UnitPrice::of($this->amount_paid)->toString(),
            'change_due' => UnitPrice::of($this->change_due)->toString(),
            'sold_on' => $this->sold_on?->format('Y-m-d'),
            'sold_at' => $this->sold_at?->toISOString(),
            'note' => $this->note,
            'lines' => SaleLineResource::collection($this->whenLoaded('lines')),
            'returns' => SaleReturnResource::collection($this->whenLoaded('returns')),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
