<?php

namespace App\Application\Platform;

use App\Enums\PlatformAdminStatus;
use App\Enums\PlatformRole;
use App\Models\PlatformAdmin;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use LogicException;

final class PlatformAdminService
{
    public function grant(?User $actor, User $target, PlatformRole $role, ?string $notes = null): PlatformAdmin
    {
        return DB::transaction(function () use ($actor, $target, $role, $notes) {
            $admin = PlatformAdmin::query()->where('user_id', $target->getKey())->lockForUpdate()->first();

            if ($admin?->isActive()) {
                throw new LogicException('This user is already a platform administrator.');
            }

            $admin ??= new PlatformAdmin;

            $admin->forceFill([
                'user_id' => $target->getKey(),
                'role' => $role,
                'status' => PlatformAdminStatus::Active,
                'granted_by_user_id' => $actor?->getKey(),
                'granted_at' => now(),
                'revoked_by_user_id' => null,
                'revoked_at' => null,
                'notes' => $notes,
            ])->save();

            app(PlatformAuditLogger::class)->record(
                $actor,
                'platform.admin.granted',
                'platform_admin',
                $admin->getKey(),
                ['user_id' => $target->getKey(), 'role' => $role->value],
            );

            return $admin->fresh(['user']);
        });
    }

    public function updateRole(?User $actor, PlatformAdmin $admin, PlatformRole $role, ?string $notes = null): PlatformAdmin
    {
        return DB::transaction(function () use ($actor, $admin, $role, $notes) {
            if (! $admin->isActive()) {
                throw new LogicException('Revoked grants cannot be updated.');
            }

            if ($admin->role === PlatformRole::SuperAdmin && $role !== PlatformRole::SuperAdmin) {
                $this->guardLastSuperAdmin($admin);
            }

            $previous = $admin->role;

            $admin->forceFill([
                'role' => $role,
                'notes' => $notes ?? $admin->notes,
            ])->save();

            app(PlatformAuditLogger::class)->record(
                $actor,
                'platform.admin.role_changed',
                'platform_admin',
                $admin->getKey(),
                ['user_id' => $admin->user_id, 'from' => $previous->value, 'to' => $role->value],
            );

            return $admin->fresh(['user']);
        });
    }

    public function revoke(?User $actor, PlatformAdmin $admin): PlatformAdmin
    {
        return DB::transaction(function () use ($actor, $admin) {
            if (! $admin->isActive()) {
                throw new LogicException('This grant is already revoked.');
            }

            if ($actor !== null && $admin->user_id === $actor->getKey()) {
                throw new LogicException('You cannot revoke your own platform access.');
            }

            if ($admin->role === PlatformRole::SuperAdmin) {
                $this->guardLastSuperAdmin($admin);
            }

            $admin->forceFill([
                'status' => PlatformAdminStatus::Revoked,
                'revoked_by_user_id' => $actor->getKey(),
                'revoked_at' => now(),
            ])->save();

            app(PlatformAuditLogger::class)->record(
                $actor,
                'platform.admin.revoked',
                'platform_admin',
                $admin->getKey(),
                ['user_id' => $admin->user_id, 'role' => $admin->role->value],
            );

            return $admin->fresh(['user']);
        });
    }

    /**
     * The platform must never be left without an active super admin.
     *
     * PostgreSQL rejects FOR UPDATE alongside an aggregate, so the rows are
     * locked first and counted in PHP. Locking the rows (not a count) is what
     * makes two concurrent revocations unable to both pass this check.
     */
    private function guardLastSuperAdmin(PlatformAdmin $admin): void
    {
        $remaining = PlatformAdmin::query()
            ->active()
            ->where('role', PlatformRole::SuperAdmin)
            ->whereKeyNot($admin->getKey())
            ->lockForUpdate()
            ->pluck('id');

        if ($remaining->isEmpty()) {
            throw new LogicException('At least one active super admin is required.');
        }
    }
}
