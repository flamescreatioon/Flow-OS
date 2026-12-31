<?php

namespace App\Http\Requests\Finance;

use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Rules\CanonicalDecimal;
use Illuminate\Foundation\Http\FormRequest;

class CloseCashSessionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'counted_cash' => ['required', new CanonicalDecimal(UnitPrice::SCALE)],
            'note' => ['nullable', 'string', 'max:500'],
        ];
    }
}
