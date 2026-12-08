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
            // The address may not have an account yet: an unknown email is
            // invited rather than rejected.
            'email' => ['required', 'email', 'max:255'],
            'role' => ['required', Rule::enum(PlatformRole::class)],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
