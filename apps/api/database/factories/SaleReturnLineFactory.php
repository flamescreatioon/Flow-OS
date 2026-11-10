<?php

namespace Database\Factories;

use App\Models\Organization;
use App\Models\Product;
use App\Models\SaleLine;
use App\Models\SaleReturn;
use App\Models\SaleReturnLine;
use Illuminate\Database\Eloquent\Factories\Factory;
use Ramsey\Uuid\Uuid;

/**
 * @extends Factory<SaleReturnLine>
 */
class SaleReturnLineFactory extends Factory
{
    protected $model = SaleReturnLine::class;

    public function definition(): array
    {
        return [
            'id' => Uuid::uuid7()->toString(),
            'organization_id' => Organization::factory(),
            'sale_return_id' => SaleReturn::factory(),
            'sale_line_id' => SaleLine::factory(),
            'product_id' => Product::factory(),
            'description' => fake()->words(2, true),
            'quantity' => 2500,
            'unit_price' => 100000,
            'discount' => 0,
            'tax_amount' => 0,
            'line_total' => 250000,
            'stock_movement_id' => null,
        ];
    }
}
