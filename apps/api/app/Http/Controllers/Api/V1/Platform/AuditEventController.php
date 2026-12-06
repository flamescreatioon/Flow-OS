<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Enums\PlatformPermission;
use App\Http\Controllers\Api\V1\Platform\Concerns\AuthorizesPlatform;
use App\Http\Requests\Platform\ListPlatformAuditEventsRequest;
use App\Http\Resources\Platform\PlatformAuditEventResource;
use App\Models\PlatformAuditEvent;

class AuditEventController
{
    use AuthorizesPlatform;

    public function index(ListPlatformAuditEventsRequest $request)
    {
        $this->allow($request, PlatformPermission::AuditView);
        $filters = $request->validated();

        $query = PlatformAuditEvent::query()->with('actor');

        if (! empty($filters['event_type'])) {
            $query->where('event_type', $filters['event_type']);
        }

        if (! empty($filters['entity_type'])) {
            $query->where('entity_type', $filters['entity_type']);
        }

        if (! empty($filters['actor_user_id'])) {
            $query->where('actor_user_id', $filters['actor_user_id']);
        }

        if (! empty($filters['from'])) {
            $query->where('created_at', '>=', $filters['from']);
        }

        if (! empty($filters['to'])) {
            $query->where('created_at', '<=', $filters['to']);
        }

        return PlatformAuditEventResource::collection(
            $query->orderByDesc('created_at')->orderByDesc('id')->paginate($request->perPage())
        );
    }
}
