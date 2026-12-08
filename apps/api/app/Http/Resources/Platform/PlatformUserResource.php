<?php

namespace App\Http\Resources\Platform;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PlatformUserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'status' => $this->status?->value,
            'email_verified_at' => $this->email_verified_at?->toISOString(),
            'mfa_enrolled' => $this->hasMfaEnrolled(),
            // The back office must not offer destructive actions on the
            // operator's own account; the API rejects them either way.
            'is_self' => $request->user()?->getKey() === $this->id,
            'platform_role' => $this->whenLoaded(
                'platformAdmin',
                fn () => $this->platformAdmin?->isActive() ? $this->platformAdmin->role->value : null,
            ),
            'memberships_count' => $this->whenCounted('memberships'),
            'memberships' => $this->whenLoaded('memberships', fn () => $this->memberships->map(fn ($membership) => [
                'id' => $membership->id,
                'organization_id' => $membership->organization_id,
                'organization_name' => $membership->organization?->name,
                'status' => $membership->status?->value,
                'joined_at' => $membership->joined_at?->toISOString(),
            ])->all()),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
