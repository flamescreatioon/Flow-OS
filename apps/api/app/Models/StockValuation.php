<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Ramsey\Uuid\Uuid;

/**
 * A derived read model of a product's weighted-average unit cost.
 *
 * The valuation is maintained from the movement records in the same
 * transaction that records them, and is never business authority. There is
 * no endpoint that writes it directly.
 */
class StockValuation extends Model
{
    protected $table = 'stock_valuations';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'organization_id',
        'product_id',
        'avg_unit_cost',
    ];

    protected $casts = [
        'avg_unit_cost' => 'integer',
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

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
