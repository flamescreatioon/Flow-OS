<?php

namespace App\Http\Requests\Platform;

use App\Enums\PlatformRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePlatformAdminRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'email' => ['required', 'email', 'max:255', 'exists:users,email'],
            'role' => ['required', Rule::enum(PlatformRole::class)],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
