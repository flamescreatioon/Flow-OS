<?php

namespace App\Models;

use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Enums\PaymentMethod;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Ramsey\Uuid\Uuid;

/**
 * A recorded return of goods against a finalized sale (ADR 0041).
 *
 * A return is recorded on creation: the return, its prorated snapshot lines,
 * and one return-category movement per stocked line are written in a single
 * transaction. The refund is authored by the server from the sold lines; the
 * record is append-only and there is no update or delete path.
 */
class SaleReturn extends Model
{
    use HasFactory;

    protected $table = 'sale_returns';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'organization_id',
        'sale_id',
        'return_number',
        'document_number',
        'status',
        'refund_method',
        'currency',
        'subtotal',
        'discount_total',
        'tax_total',
        'refund_total',
        'reason',
        'returned_on',
        'returned_at',
    ];

    protected $casts = [
        'refund_method' => PaymentMethod::class,
        'returned_on' => 'date',
        'returned_at' => 'datetime',
        'return_number' => 'integer',
        'subtotal' => 'integer',
        'discount_total' => 'integer',
        'tax_total' => 'integer',
        'refund_total' => 'integer',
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

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    public function lines(): HasMany
    {
        return $this->hasMany(SaleReturnLine::class);
    }

    public function isRecorded(): bool
    {
        return $this->status === 'recorded';
    }

    public function refundTotal(): UnitPrice
    {
        return UnitPrice::of($this->refund_total);
    }
}
