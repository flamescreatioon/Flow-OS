<?php

namespace App\Models;

use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Enums\PaymentDirection;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Enums\SyncResource;
use App\Models\Concerns\RecordsSyncChanges;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Ramsey\Uuid\Uuid;

/**
 * A settlement record (ADR 0045).
 *
 * A payment is money received or paid out. It carries no stock effect and
 * never rewrites the document it settles: the allocation rows say what was
 * settled, and a document's outstanding balance is derived by subtracting the
 * live allocations from its total. Void is terminal and retained as evidence.
 */
class Payment extends Model
{
    use HasFactory;
    use RecordsSyncChanges;

    protected $table = 'payments';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'organization_id',
        'direction',
        'payment_number',
        'document_number',
        'status',
        'voided_at',
        'method',
        'currency',
        'amount',
        'customer_id',
        'supplier_id',
        'reference',
        'paid_on',
        'paid_at',
        'note',
    ];

    protected $casts = [
        'direction' => PaymentDirection::class,
        'status' => PaymentStatus::class,
        'method' => PaymentMethod::class,
        'voided_at' => 'datetime',
        'paid_on' => 'date',
        'paid_at' => 'datetime',
        'payment_number' => 'integer',
        'amount' => 'integer',
    ];

    protected static function booted(): void
    {
        static::creating(function (self $model) {
            if (empty($model->id)) {
                $model->id = Uuid::uuid7()->toString();
            }
        });
    }

    public function syncResource(): SyncResource
    {
        return SyncResource::Payment;
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function allocations(): HasMany
    {
        return $this->hasMany(PaymentAllocation::class);
    }

    public function isVoided(): bool
    {
        return $this->status === PaymentStatus::Voided;
    }

    /**
     * The amount still applying to documents, at the unit price scale.
     *
     * A voided payment settles nothing. A live payment settles exactly what
     * its allocations say, so the amount is their sum.
     */
    public function liveAmount(): int
    {
        return $this->isVoided() ? 0 : (int) $this->allocations()->sum('amount');
    }

    public function amountValue(): UnitPrice
    {
        return UnitPrice::of($this->amount);
    }
}
