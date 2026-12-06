<?php

namespace App\Enums;

enum PlatformAdminStatus: string
{
    case Active = 'active';
    case Revoked = 'revoked';
}
