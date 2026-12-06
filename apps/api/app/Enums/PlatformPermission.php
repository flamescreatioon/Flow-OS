<?php

namespace App\Enums;

/**
 * Capabilities of the platform surface. These are deliberately separate from
 * organization PermissionKey values: platform privilege is never an admin
 * bypass of tenant isolation.
 */
enum PlatformPermission: string
{
    case View = 'platform.view';
    case OrganizationsManage = 'platform.organizations.manage';
    case UsersManage = 'platform.users.manage';
    case AdminsManage = 'platform.admins.manage';
    case SettingsManage = 'platform.settings.manage';
    case AuditView = 'platform.audit.view';
    case WaitlistView = 'platform.waitlist.view';

    public static function keys(): array
    {
        return array_column(self::cases(), 'value');
    }
}
