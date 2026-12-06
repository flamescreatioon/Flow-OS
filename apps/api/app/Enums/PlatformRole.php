<?php

namespace App\Enums;

/**
 * Platform administration is a separate authority from organization
 * membership (ADR 0043). A platform role never grants tenant access and never
 * makes an organization current; it only authorizes the platform surface.
 */
enum PlatformRole: string
{
    case SuperAdmin = 'super_admin';
    case Support = 'support';

    /**
     * @return array<int, PlatformPermission>
     */
    public function permissions(): array
    {
        return match ($this) {
            self::SuperAdmin => PlatformPermission::cases(),
            self::Support => [
                PlatformPermission::View,
                PlatformPermission::AuditView,
                PlatformPermission::WaitlistView,
            ],
        };
    }

    public function label(): string
    {
        return match ($this) {
            self::SuperAdmin => 'Super admin',
            self::Support => 'Support',
        };
    }
}
