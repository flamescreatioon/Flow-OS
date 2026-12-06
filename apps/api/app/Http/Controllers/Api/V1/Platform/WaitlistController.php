<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Enums\PlatformPermission;
use App\Http\Controllers\Api\V1\Platform\Concerns\AuthorizesPlatform;
use App\Http\Requests\Platform\ListWaitlistRequest;
use App\Http\Resources\Platform\PlatformWaitlistResource;
use App\Models\WaitlistSubscription;

class WaitlistController
{
    use AuthorizesPlatform;

    public function index(ListWaitlistRequest $request)
    {
        $this->allow($request, PlatformPermission::WaitlistView);
        $filters = $request->validated();

        $query = WaitlistSubscription::query();

        if (! empty($filters['q'])) {
            $query->search($filters['q'], ['email']);
        }

        if (! empty($filters['source'])) {
            $query->where('source', $filters['source']);
        }

        return PlatformWaitlistResource::collection(
            $query->orderByDesc('created_at')->paginate($request->perPage())
        );
    }
}
