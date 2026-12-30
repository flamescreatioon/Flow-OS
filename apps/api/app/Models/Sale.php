<?php

namespace App\Models;

use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Enums\PaymentMethod;
use App\Enums\SaleStatus;
use App\Enums\TaxMode;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Ramsey\Uuid\Uuid;

/**
 * A finalized point-of-sale sale (ADR 0040).
 *
 * A sale is finalized on creation: the sale, its snapshot lines, and one
 * sale-category movement per stocked line are written in a single
 * transaction. Void is terminal and retained as evidence; the stock comes
 * back through correcting return movements. There is no update or delete
 * path.
 */
class Sale extends Model
{
    use HasFactory;

    protected $table = 'sales';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'organization_id',
        'customer_id',
        'customer_name',
        'cashier_id',
        'location_id',
        'sale_number',
        'document_number',
        'status',
        'voided_at',
        'payment_method',
        'currency',
        'subtotal',
        'discount_total',
        'tax_total',
        'grand_total',
        'amount_paid',
        'change_due',
        'tax_rate_percent',
        'tax_mode',
        'sold_on',
        'sold_at',
        'note',
    ];

    protected $casts = [
        'status' => SaleStatus::class,
        'tax_mode' => TaxMode::class,
        'payment_method' => PaymentMethod::class,
        'voided_at' => 'datetime',
        'sold_on' => 'date',
        'sold_at' => 'datetime',
        'sale_number' => 'integer',
        'tax_rate_percent' => 'integer',
        'subtotal' => 'integer',
        'discount_total' => 'integer',
        'tax_total' => 'integer',
        'grand_total' => 'integer',
        'amount_paid' => 'integer',
        'change_due' => 'integer',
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

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    /** The member who completed the sale at the counter; null for sales
     * recorded before cashier attribution existed. */
    public function cashier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cashier_id');
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(InventoryLocation::class, 'location_id');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(SaleLine::class);
    }

    public function returns(): HasMany
    {
        return $this->hasMany(SaleReturn::class)
            ->orderByDesc('created_at')
            ->orderByDesc('id');
    }

    public function isFinalized(): bool
    {
        return $this->status === SaleStatus::Finalized;
    }

    public function isVoided(): bool
    {
        return $this->status === SaleStatus::Voided;
    }

    /**
     * The document grand total as an exact amount at the unit price scale.
     */
    public function grandTotal(): UnitPrice
    {
        return UnitPrice::of($this->grand_total);
    }

    /**
     * The amount tendered as an exact amount at the unit price scale.
     */
    public function amountPaid(): UnitPrice
    {
        return UnitPrice::of($this->amount_paid);
    }

    /**
     * The change handed back as an exact amount at the unit price scale.
     */
    public function changeDue(): UnitPrice
    {
        return UnitPrice::of($this->change_due);
    }

    /**
     * The document tax total as an exact amount at the unit price scale.
     */
    public function taxTotal(): UnitPrice
    {
        return UnitPrice::of($this->tax_total);
    }
}
