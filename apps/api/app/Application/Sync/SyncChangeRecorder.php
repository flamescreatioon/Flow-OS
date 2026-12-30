<?php

namespace App\Application\Sync;

use App\Enums\SyncOperation;
use App\Enums\SyncResource;
use App\Models\SyncChange;
use App\Models\SyncSequence;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

/**
 * Appends to the per-organization change log (ADR 0044).
 *
 * The sequence is allocated from `sync_sequences` with a locked increment inside
 * the caller's transaction, so a rolled-back write consumes no number and two
 * concurrent writers cannot collide. This is the only place a sequence is
 * handed out.
 */
final class SyncChangeRecorder
{
    public function record(
        string $organizationId,
        SyncResource $resource,
        string $resourceId,
        SyncOperation $operation,
        ?array $payload = null,
    ): SyncChange {
        return DB::transaction(function () use ($organizationId, $resource, $resourceId, $operation, $payload) {
            $sequence = $this->nextSequence($organizationId);

            return SyncChange::create([
                'organization_id' => $organizationId,
                'sequence' => $sequence,
                'resource' => $resource,
                'resource_id' => $resourceId,
                'operation' => $operation,
                'payload' => $payload,
                'recorded_at' => now(),
            ]);
        });
    }

    /**
     * Record a model write. The payload is the model's current state, so a
     * client that missed several updates can converge without a diff.
     */
    public function recordModel(Model $model, SyncResource $resource, SyncOperation $operation): SyncChange
    {
        return $this->record(
            $model->getAttribute('organization_id'),
            $resource,
            $model->getKey(),
            $operation,
            $operation === SyncOperation::Deleted ? null : $model->toArray(),
        );
    }

    private function nextSequence(string $organizationId): int
    {
        // Create the allocator row on first use. `insertOrIgnore` keeps two
        // first writers from racing into a duplicate-key error.
        SyncSequence::query()->insertOrIgnore([
            'organization_id' => $organizationId,
            'last_sequence' => 0,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $allocator = SyncSequence::query()->whereKey($organizationId)->lockForUpdate()->firstOrFail();
        $next = $allocator->last_sequence + 1;
        $allocator->forceFill(['last_sequence' => $next, 'updated_at' => now()])->save();

        return $next;
    }
}
