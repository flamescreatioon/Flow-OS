<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Ramsey\Uuid\Uuid;

/**
 * A public newsletter/waitlist signup from the landing page.
 *
 * Deliberately NOT tenant-scoped: there is no organization yet at signup
 * time. No auth, no membership, no organization_id. Email is unique and
 * lowercased at write time so resubscribes stay idempotent.
 */
class WaitlistSubscription extends Model
{
    use HasFactory;

    protected $table = 'waitlist_subscriptions';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'email',
        'source',
    ];

    protected $casts = [
        'confirmed_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::creating(function (self $model) {
            if (empty($model->id)) {
                $model->id = Uuid::uuid7()->toString();
            }
            $model->email = mb_strtolower(trim($model->email));
        });

        static::updating(function (self $model) {
            if ($model->isDirty('email')) {
                $model->email = mb_strtolower(trim($model->email));
            }
        });
    }
}
