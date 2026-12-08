<?php

namespace App\Http\Middleware;

use App\Application\Platform\PlatformSettingsService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Returns 503 for public and tenant API traffic while maintenance mode is on.
 * Health, authentication, and platform routes stay reachable so operators can
 * sign in and turn maintenance mode back off.
 */
class EnsureNotInMaintenance
{
    /**
     * @var array<int, string>
     */
    private const EXEMPT_PREFIXES = [
        'api/v1/health',
        'api/v1/auth',
        'api/v1/platform',
        // The marketing site reads these to decide whether to show the
        // maintenance screen, so they must answer while it is on.
        'api/v1/status',
        'api/v1/landing',
        // Invited admins must be able to finish setting up their account.
        'api/v1/platform-invitations',
        'sanctum/csrf-cookie',
    ];

    public function handle(Request $request, Closure $next): Response
    {
        if (! app(PlatformSettingsService::class)->maintenanceMode()) {
            return $next($request);
        }

        foreach (self::EXEMPT_PREFIXES as $prefix) {
            if ($request->is($prefix) || $request->is($prefix.'/*')) {
                return $next($request);
            }
        }

        return response()->json([
            'error' => [
                'code' => 'MAINTENANCE_MODE',
                'message' => 'flowOS is temporarily unavailable for maintenance.',
            ],
        ], Response::HTTP_SERVICE_UNAVAILABLE);
    }
}
