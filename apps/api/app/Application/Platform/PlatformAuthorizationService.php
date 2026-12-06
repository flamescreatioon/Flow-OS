<?php

namespace App\Application\Platform;

use App\Enums\PlatformAdminStatus;
use App\Enums\PlatformPermission;
use App\Enums\PlatformRole;
use App\Models\PlatformAdmin;
use App\Models\User;

/**
 * Resolves platform authority. This is intentionally independent of
 * organization membership and never establishes tenant context (ADR 0043).
 */
final class PlatformAuthorizationService
{
    public function adminFor(User $user): ?PlatformAdmin
    {
        return PlatformAdmin::query()
            ->where('user_id', $user->getKey())
            ->where('status', PlatformAdminStatus::Active)
            ->first();
    }

    public function roleFor(User $user): ?PlatformRole
    {
        return $this->adminFor($user)?->role;
    }

    public function isPlatformAdmin(User $user): bool
    {
        return $this->adminFor($user) !== null;
    }

    public function allows(User $user, PlatformPermission $permission): bool
    {
        $role = $this->roleFor($user);

        return $role !== null && in_array($permission, $role->permissions(), true);
    }
}
