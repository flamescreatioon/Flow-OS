<?php

namespace App\Models;

use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Domain\Shared\ValueObjects\Quantity;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Ramsey\Uuid\Uuid;

/**
 * One sold line of a sale.
 *
 * The description and every commercial value are snapshotted at finalization,
 * so a sale never depends on the current catalogue entry. The list price is
 * resolved by the server from the catalogue; the client only states the
 * product, the quantity, and an optional discount. In inclusive tax mode the
 * tax sits inside line_total; otherwise it is added on top of it.
 */
class SaleLine extends Model
{
    use HasFactory;

    protected $table = 'sale_lines';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'organization_id',
        'sale_id',
        'product_id',
        'description',
        'quantity',
        'unit_price',
        'discount',
        'tax_amount',
        'line_total',
        'stock_movement_id',
    ];

    protected $casts = [
        'quantity' => 'integer',
        'unit_price' => 'integer',
        'discount' => 'integer',
        'tax_amount' => 'integer',
        'line_total' => 'integer',
    ];

    protected static function booted(): void
    {
        static::creating(function (self $model) {
            if (empty($model->id)) {
                $model->id = Uuid::uuid7()->toString();
            }
        });
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function quantity(): Quantity
    {
        return Quantity::of($this->quantity);
    }

    public function unitPrice(): UnitPrice
    {
        return UnitPrice::of($this->unit_price);
    }

    public function discount(): UnitPrice
    {
        return UnitPrice::of($this->discount);
    }

    public function taxAmount(): UnitPrice
    {
        return UnitPrice::of($this->tax_amount);
    }

    public function lineTotal(): UnitPrice
    {
        return UnitPrice::of($this->line_total);
    }
}
