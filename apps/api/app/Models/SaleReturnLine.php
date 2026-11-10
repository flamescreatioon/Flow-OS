<?php

namespace App\Models;

use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Domain\Shared\ValueObjects\Quantity;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Ramsey\Uuid\Uuid;

/**
 * One returned line of a sale return.
 *
 * The commercial values are prorated from the sold line by the server: a full
 * return of a line reproduces the sold values exactly, and a partial return
 * refunds the proportional share.
 */
class SaleReturnLine extends Model
{
    use HasFactory;

    protected $table = 'sale_return_lines';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'organization_id',
        'sale_return_id',
        'sale_line_id',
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

    public function saleReturn(): BelongsTo
    {
        return $this->belongsTo(SaleReturn::class);
    }

    public function saleLine(): BelongsTo
    {
        return $this->belongsTo(SaleLine::class);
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
