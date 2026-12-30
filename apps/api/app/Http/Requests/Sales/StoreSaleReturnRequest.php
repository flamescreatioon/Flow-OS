<?php

namespace App\Http\Requests\Sales;

use App\Domain\Shared\ValueObjects\Quantity;
use App\Enums\PaymentMethod;
use App\Rules\CanonicalDecimal;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreSaleReturnRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'lines' => ['required', 'array', 'min:1'],
            'lines.*.sale_line_id' => ['required', 'uuid'],
            'lines.*.quantity' => ['required', new CanonicalDecimal(Quantity::SCALE)],
            // The refund amount and the prorated values are authored by the
            // server from the sold lines; the client states only the lines
            // coming back and how the money was refunded.
            'refund_method' => ['sometimes', Rule::enum(PaymentMethod::class)],
            'reason' => ['nullable', 'string', 'max:500'],
        ];
    }
}
