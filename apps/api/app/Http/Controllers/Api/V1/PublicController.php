<?php

namespace App\Http\Controllers\Api\V1;

use App\Application\Platform\LandingContentService;
use App\Application\Platform\PlatformSettingsService;
use Illuminate\Http\JsonResponse;

/**
 * Unauthenticated reads used by the marketing site. Both endpoints stay
 * reachable during maintenance: the status endpoint is how the site learns it
 * should show the maintenance screen at all.
 */
class PublicController
{
    public function status(PlatformSettingsService $settings): JsonResponse
    {
        return response()->json(['data' => [
            'maintenance_mode' => $settings->maintenanceMode(),
            'announcement' => $settings->get(PlatformSettingsService::ANNOUNCEMENT),
            'support_email' => $settings->get(PlatformSettingsService::SUPPORT_EMAIL),
            'signup_enabled' => $settings->signupEnabled(),
            'waitlist_enabled' => $settings->waitlistEnabled(),
        ]]);
    }

    public function landing(LandingContentService $content): JsonResponse
    {
        return response()->json(['data' => $content->all()]);
    }
}
