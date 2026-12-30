<?php

namespace App\Http\Requests\Sales;

use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Domain\Shared\ValueObjects\Quantity;
use App\Enums\PaymentMethod;
use App\Rules\CanonicalDecimal;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreSaleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'location_id' => ['required', 'uuid'],
            'customer_id' => ['nullable', 'uuid'],
            'lines' => ['required', 'array', 'min:1'],
            'lines.*.product_id' => ['required', 'uuid'],
            'lines.*.quantity' => ['required', new CanonicalDecimal(Quantity::SCALE)],
            'lines.*.discount' => ['nullable', new CanonicalDecimal(UnitPrice::SCALE)],
            // The unit price is not client input: the server resolves the
            // catalogue list price for every line (ADR 0040).
            'payment_method' => ['sometimes', Rule::enum(PaymentMethod::class)],
            'amount_paid' => ['required', new CanonicalDecimal(UnitPrice::SCALE)],
            'note' => ['nullable', 'string', 'max:500'],
        ];
    }
}
