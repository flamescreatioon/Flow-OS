<?php

namespace App\Models\Concerns;

use App\Application\Sync\SyncChangeRecorder;
use App\Enums\SyncOperation;
use App\Enums\SyncResource;
use Illuminate\Database\Eloquent\Model;

/**
 * Publishes a model's writes to the change feed (ADR 0044).
 *
 * The change row is written in the same transaction as the model write, so a
 * rolled-back write leaves no change behind and a call site cannot forget to
 * record one. Only Eloquent writes are observed: a bulk `UPDATE`/`DELETE`
 * statement bypasses this and must record its changes explicitly.
 *
 * The model must declare `syncResource()` and carry `organization_id`.
 */
trait RecordsSyncChanges
{
    public static function bootRecordsSyncChanges(): void
    {
        static::created(function (Model $model) {
            app(SyncChangeRecorder::class)->recordModel($model, $model->syncResource(), SyncOperation::Created);
        });

        static::updated(function (Model $model) {
            app(SyncChangeRecorder::class)->recordModel($model, $model->syncResource(), SyncOperation::Updated);
        });

        static::deleted(function (Model $model) {
            app(SyncChangeRecorder::class)->recordModel($model, $model->syncResource(), SyncOperation::Deleted);
        });
    }

    abstract public function syncResource(): SyncResource;
}
