<?php

namespace App\Http\Requests\Platform;

use App\Enums\PlatformRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdatePlatformAdminRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'role' => ['required', Rule::enum(PlatformRole::class)],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
