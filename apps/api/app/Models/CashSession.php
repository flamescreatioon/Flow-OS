<?php

namespace App\Models;

use App\Enums\CashSessionStatus;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Ramsey\Uuid\Uuid;

/**
 * A cash/till session (ADR 0046).
 *
 * The opening float is stated at open. Expected cash is derived from the cash
 * movements inside the session window; closing snapshots the expected total,
 * the counted total, and the variance. There is no reopen or edit path.
 */
class CashSession extends Model
{
    use HasFactory;

    protected $table = 'cash_sessions';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'organization_id',
        'branch_id',
        'session_number',
        'document_number',
        'status',
        'opening_float',
        'expected_cash',
        'counted_cash',
        'variance',
        'opened_by',
        'closed_by',
        'opened_at',
        'closed_at',
        'note',
    ];

    protected $casts = [
        'status' => CashSessionStatus::class,
        'opening_float' => 'integer',
        'expected_cash' => 'integer',
        'counted_cash' => 'integer',
        'variance' => 'integer',
        'session_number' => 'integer',
        'opened_at' => 'datetime',
        'closed_at' => 'datetime',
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

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function opener(): BelongsTo
    {
        return $this->belongsTo(User::class, 'opened_by');
    }

    public function closer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'closed_by');
    }

    public function isOpen(): bool
    {
        return $this->status === CashSessionStatus::Open;
    }
}
