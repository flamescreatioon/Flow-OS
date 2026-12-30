<?php

namespace App\Http\Resources;

use App\Domain\Catalogue\ValueObjects\UnitPrice;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PaymentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'organization_id' => $this->organization_id,
            'direction' => $this->direction?->value,
            'payment_number' => $this->payment_number,
            'document_number' => $this->document_number,
            'status' => $this->status?->value,
            'voided_at' => $this->voided_at?->toISOString(),
            'method' => $this->method?->value,
            'currency' => $this->currency,
            'amount' => UnitPrice::of($this->amount)->toString(),
            'customer_id' => $this->customer_id,
            'supplier_id' => $this->supplier_id,
            'reference' => $this->reference,
            'paid_on' => $this->paid_on?->format('Y-m-d'),
            'paid_at' => $this->paid_at?->toISOString(),
            'note' => $this->note,
            'allocations' => $this->whenLoaded(
                'allocations',
                fn () => $this->allocations->map(fn ($allocation) => [
                    'id' => $allocation->id,
                    'type' => $allocation->allocatable_type?->value,
                    'document_id' => $allocation->allocatable_id,
                    'amount' => UnitPrice::of($allocation->amount)->toString(),
                ])->values()
            ),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
