<?php

namespace App\Http\Requests\Platform;

use App\Models\PlatformAdminInvitation;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Password;

/**
 * Name and password are only required when the invited address has no account
 * yet; an existing account keeps its credentials.
 */
class AcceptPlatformInvitationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $needsAccount = $this->needsAccount();

        return [
            'name' => [$needsAccount ? 'required' : 'nullable', 'string', 'max:255'],
            'password' => $needsAccount
                ? ['required', 'confirmed', Password::min(12)->mixedCase()->numbers()->symbols()]
                : ['nullable'],
        ];
    }

    private function needsAccount(): bool
    {
        $token = (string) $this->route('token');

        if ($token === '') {
            return true;
        }

        $invitation = PlatformAdminInvitation::query()
            ->where('token_hash', hash('sha256', $token))
            ->first();

        if ($invitation === null) {
            return true;
        }

        return ! User::query()->where('email', $invitation->email)->exists();
    }
}
