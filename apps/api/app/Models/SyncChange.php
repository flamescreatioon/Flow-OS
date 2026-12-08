<?php

namespace App\Models;

use App\Enums\SyncOperation;
use App\Enums\SyncResource;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Ramsey\Uuid\Uuid;

/**
 * One resource that changed, in the per-organization change log (ADR 0044).
 *
 * Rows are append-only. `sequence` is the only ordering authority: it is
 * allocated per organization inside the writing transaction, so it is monotonic
 * and never reused after a rollback. A client never constructs or edits a
 * cursor; it only returns the one the server issued.
 */
class SyncChange extends Model
{
    protected $table = 'sync_changes';

    /**
     * The log is append-only: `recorded_at` is the only timestamp a row has, so
     * there is no `updated_at` to maintain.
     */
    public $timestamps = false;

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'organization_id',
        'sequence',
        'resource',
        'resource_id',
        'operation',
        'payload',
        'recorded_at',
    ];

    protected $casts = [
        'sequence' => 'integer',
        'resource' => SyncResource::class,
        'operation' => SyncOperation::class,
        'payload' => 'array',
        'recorded_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::creating(function (self $model) {
            if (empty($model->id)) {
                $model->id = Uuid::uuid7()->toString();
            }
        });
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }
}
