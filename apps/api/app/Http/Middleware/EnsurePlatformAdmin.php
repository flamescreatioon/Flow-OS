<?php

namespace App\Http\Middleware;

use App\Application\Platform\PlatformAuthorizationService;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\Response;

/**
 * Platform administration is an explicit path, never an admin bypass of
 * tenant isolation (ADR 0043). This middleware only admits active platform
 * grants; it does not establish tenant context.
 */
class EnsurePlatformAdmin
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user || ! app(PlatformAuthorizationService::class)->isPlatformAdmin($user)) {
            Log::notice('Platform access denied.', [
                'event' => 'platform.access.denied',
                'user_id' => $user?->getAuthIdentifier(),
            ]);

            return response()->json([
                'error' => [
                    'code' => 'PLATFORM_ACCESS_DENIED',
                    'message' => 'Platform administration access is required.',
                ],
            ], Response::HTTP_FORBIDDEN);
        }

        return $next($request);
    }
}
