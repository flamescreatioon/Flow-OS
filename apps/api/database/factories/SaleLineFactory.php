<?php

namespace Database\Factories;

use App\Models\Product;
use App\Models\Sale;
use App\Models\SaleLine;
use Illuminate\Database\Eloquent\Factories\Factory;
use Ramsey\Uuid\Uuid;

/**
 * @extends Factory<SaleLine>
 */
class SaleLineFactory extends Factory
{
    protected $model = SaleLine::class;

    public function definition(): array
    {
        return [
            'id' => Uuid::uuid7()->toString(),
            'organization_id' => Organization::factory(),
            'sale_id' => Sale::factory(),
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
