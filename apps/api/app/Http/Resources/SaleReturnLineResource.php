<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SaleReturnLineResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'sale_return_id' => $this->sale_return_id,
            'sale_line_id' => $this->sale_line_id,
            'product_id' => $this->product_id,
            'description' => $this->description,
            // Exact decimal string in thousandths of a unit of measure.
            'quantity' => $this->quantity()->toString(),
            'unit_price' => $this->unitPrice()->toString(),
            'discount' => $this->discount()->toString(),
            'tax_amount' => $this->taxAmount()->toString(),
            'line_total' => $this->lineTotal()->toString(),
        ];
    }
}
