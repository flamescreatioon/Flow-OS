<?php

namespace App\Models;

use App\Enums\PlatformAdminStatus;
use App\Enums\PlatformRole;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Ramsey\Uuid\Uuid;

/**
 * A platform-level grant. This is not an organization membership and carries
 * no tenant authority; see ADR 0043.
 */
class PlatformAdmin extends Model
{
    use HasFactory;

    protected $table = 'platform_admins';

    protected $keyType = 'string';

    public $incrementing = false;

    /**
     * Grants are server-controlled. Application use cases assign fields
     * explicitly rather than mass-assigning request input.
     *
     * @var array<int, string>
     */
    protected $fillable = [];

    protected $casts = [
        'role' => PlatformRole::class,
        'status' => PlatformAdminStatus::class,
        'granted_at' => 'datetime',
        'revoked_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::creating(function (self $model) {
            if (empty($model->id)) {
                $model->id = Uuid::uuid7()->toString();
            }
        });
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', PlatformAdminStatus::Active);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function grantedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'granted_by_user_id');
    }

    public function revokedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'revoked_by_user_id');
    }

    public function isActive(): bool
    {
        return $this->status === PlatformAdminStatus::Active;
    }
}
