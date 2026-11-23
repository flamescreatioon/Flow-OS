<?php

namespace App\Enums;

/**
 * Platform-level actor roles (ADR 0038). These live on the global user and
 * are deliberately separate from organization memberships; they never imply
 * membership or a tenant-isolation bypass on their own.
 */
enum PlatformRole: string
{
    case PlatformAdmin = 'platform_admin';
}
