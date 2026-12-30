<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Organization representation for the platform back office (ADR 0038).
 * Adds cross-tenant counts that tenant-facing endpoints never expose;
 * counts appear only when the query used withCount().
 */
class PlatformOrganizationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return array_merge(parent::toArray($request), [
            'memberships_count' => $this->whenCounted('memberships'),
            'branches_count' => $this->whenCounted('branches'),
        ]);
    }
}
