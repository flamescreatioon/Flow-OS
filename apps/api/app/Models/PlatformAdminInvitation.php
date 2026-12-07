<?php

namespace App\Models;

use App\Enums\PlatformRole;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Ramsey\Uuid\Uuid;

/**
 * A pending offer of platform authority to an email address. The grant itself
 * is only written when the invitation is accepted, so an unaccepted invite
 * never confers access (ADR 0043).
 */
class PlatformAdminInvitation extends Model
{
    protected $table = 'platform_admin_invitations';

    protected $keyType = 'string';

    public $incrementing = false;

    /**
     * Invitations are server-controlled; use cases assign fields explicitly.
     *
     * @var array<int, string>
     */
    protected $fillable = [];

    protected $casts = [
        'role' => PlatformRole::class,
        'expires_at' => 'datetime',
        'accepted_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::creating(function (self $model) {
            if (empty($model->id)) {
                $model->id = Uuid::uuid7()->toString();
            }
        });
    }

    public function scopePending(Builder $query): Builder
    {
        return $query->whereNull('accepted_at')->where('expires_at', '>', now());
    }

    public function invitedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'invited_by_user_id');
    }

    public function acceptedUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'accepted_user_id');
    }

    public function isAccepted(): bool
    {
        return $this->accepted_at !== null;
    }

    public function isExpired(): bool
    {
        return $this->expires_at->isPast();
    }
}
