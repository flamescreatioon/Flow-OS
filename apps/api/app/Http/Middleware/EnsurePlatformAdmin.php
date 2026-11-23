<?php

namespace App\Http\Middleware;

use App\Enums\PlatformRole;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Guards the /api/v1/platform/* surface (ADR 0038). Platform administration
 * is a property of the authenticated user, never of an organization
 * membership or a tenant selector such as X-Organization-ID.
 */
class EnsurePlatformAdmin
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->user()?->platform_role !== PlatformRole::PlatformAdmin) {
            return response()->json([
                'error' => [
                    'code' => 'FORBIDDEN',
                    'message' => 'Platform administrator access is required.',
                ],
            ], Response::HTTP_FORBIDDEN);
        }

        return $next($request);
    }
}
