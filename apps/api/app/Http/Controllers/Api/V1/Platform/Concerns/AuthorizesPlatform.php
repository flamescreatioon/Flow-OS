<?php

namespace App\Http\Controllers\Api\V1\Platform\Concerns;

use App\Application\Platform\PlatformAuthorizationService;
use App\Enums\PlatformPermission;
use Illuminate\Http\Request;

trait AuthorizesPlatform
{
    private function allow(Request $request, PlatformPermission $permission): void
    {
        abort_unless(
            app(PlatformAuthorizationService::class)->allows($request->user(), $permission),
            403,
            'This platform action is not permitted for your role.',
        );
    }
}
