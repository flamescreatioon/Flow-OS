<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Application\Platform\PlatformOverviewService;
use App\Enums\PlatformPermission;
use App\Http\Controllers\Api\V1\Platform\Concerns\AuthorizesPlatform;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OverviewController
{
    use AuthorizesPlatform;

    public function show(Request $request, PlatformOverviewService $service): JsonResponse
    {
        $this->allow($request, PlatformPermission::View);

        return response()->json(['data' => $service->summary()]);
    }
}
