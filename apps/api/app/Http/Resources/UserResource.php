<?php

namespace App\Http\Resources;

use App\Application\Platform\PlatformAuthorizationService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $viewer = $request->user();

        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'status' => $this->status?->value ?? 'active',
            'email_verified_at' => $this->email_verified_at?->toISOString(),
            // Platform authority is only disclosed to the account itself; it is
            // never exposed through another user's representation.
            'platform_role' => $viewer !== null && $viewer->is($this->resource)
                ? app(PlatformAuthorizationService::class)->roleFor($this->resource)?->value
                : null,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
