<?php

namespace App\Http\Resources;

use App\Models\SyncChange;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One change in the pull feed (ADR 0044).
 *
 * `operation: deleted` is a tombstone: the resource no longer exists, so the
 * client removes or hides it instead of looking it up.
 */
class SyncChangeResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        /** @var SyncChange $change */
        $change = $this->resource;

        return [
            'sequence' => (int) $change->sequence,
            // `resource` is both a column and JsonResource's wrapped-model
            // property, so the model is read explicitly rather than through
            // `$this->resource`.
            'resource' => $change->resource->value,
            'resource_id' => $change->resource_id,
            'operation' => $change->operation->value,
            'payload' => $change->payload,
            'recorded_at' => $change->recorded_at?->toISOString(),
        ];
    }
}
