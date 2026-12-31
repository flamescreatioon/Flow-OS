<?php

namespace App\Http\Requests\Finance;

use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Rules\CanonicalDecimal;
use Illuminate\Foundation\Http\FormRequest;

class StoreCashSessionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'branch_id' => ['nullable', 'uuid'],
            'opening_float' => ['required', new CanonicalDecimal(UnitPrice::SCALE)],
            'note' => ['nullable', 'string', 'max:500'],
        ];
    }
}
