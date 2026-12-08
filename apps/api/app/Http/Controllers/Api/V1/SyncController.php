<?php

namespace App\Http\Controllers\Api\V1;

use App\Application\Authorization\AuthorizationService;
use App\Application\Sync\RebaseRequiredException;
use App\Application\Sync\SyncPullService;
use App\Enums\PermissionKey;
use App\Http\Requests\Sync\PullChangesRequest;
use App\Http\Resources\SyncChangeResource;
use App\Models\Device;
use App\Models\Organization;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Incremental pull of the organization's change feed (ADR 0044).
 *
 * The organization in the path is the scope and `sync.pull` is the authority.
 * The cursor decides what is returned; it never decides what is allowed.
 */
class SyncController
{
    public function changes(
        PullChangesRequest $request,
        Organization $organization,
        SyncPullService $service,
    ): JsonResponse {
        abort_unless(
            app(AuthorizationService::class)->allows($request->user(), $organization, PermissionKey::SyncPull->value),
            403,
        );

        try {
            $page = $service->pull($organization, $request->cursor(), $request->limit(), $request->resource());
        } catch (RebaseRequiredException $exception) {
            return response()->json([
                'error' => [
                    'code' => 'REBASE_REQUIRED',
                    'message' => $exception->getMessage(),
                ],
            ], 409);
        }

        $this->recordDeviceProgress($request, $page['head']);

        return response()->json([
            'data' => SyncChangeResource::collection($page['changes'])->resolve(),
            'next_cursor' => $page['next_cursor'],
            'has_more' => $page['has_more'],
        ]);
    }

    /**
     * Accountability only: a device never gains access by having synced before.
     */
    private function recordDeviceProgress(Request $request, int $head): void
    {
        $deviceId = $request->header('X-Device-ID');

        if (! is_string($deviceId) || $deviceId === '') {
            return;
        }

        $device = Device::query()
            ->whereKey($deviceId)
            ->where('user_id', $request->user()->id)
            ->whereNull('revoked_at')
            ->first();

        if (! $device) {
            return;
        }

        $device->forceFill([
            'last_synced_sequence' => $head,
            'last_synced_at' => now(),
        ])->save();
    }
}
