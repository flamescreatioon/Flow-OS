<?php

namespace App\Http\Requests\Payments;

use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Enums\PaymentDirection;
use App\Enums\PaymentMethod;
use App\Enums\SettlementTarget;
use App\Rules\CanonicalDecimal;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePaymentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'direction' => ['sometimes', Rule::enum(PaymentDirection::class)],
            'method' => ['sometimes', Rule::enum(PaymentMethod::class)],
            // The total is authored by the server from the allocations; a
            // client states what each document is settled by, never a sum.
            'allocations' => ['required', 'array', 'min:1'],
            'allocations.*.type' => ['required', Rule::enum(SettlementTarget::class)],
            'allocations.*.id' => ['required', 'uuid'],
            'allocations.*.amount' => ['required', new CanonicalDecimal(UnitPrice::SCALE)],
            'customer_id' => ['nullable', 'uuid'],
            'supplier_id' => ['nullable', 'uuid'],
            'reference' => ['nullable', 'string', 'max:100'],
            'paid_on' => ['nullable', 'date_format:Y-m-d'],
            'note' => ['nullable', 'string', 'max:500'],
        ];
    }
}
