<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Application\Platform\PlatformSettingsService;
use App\Enums\PlatformPermission;
use App\Http\Controllers\Api\V1\Platform\Concerns\AuthorizesPlatform;
use App\Http\Requests\Platform\UpdatePlatformSettingsRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SettingsController
{
    use AuthorizesPlatform;

    public function index(Request $request, PlatformSettingsService $service): JsonResponse
    {
        $this->allow($request, PlatformPermission::View);

        return response()->json(['data' => $service->all()]);
    }

    public function update(UpdatePlatformSettingsRequest $request, PlatformSettingsService $service): JsonResponse
    {
        $this->allow($request, PlatformPermission::SettingsManage);

        return response()->json(['data' => $service->update($request->user(), $request->validated())]);
    }
}
