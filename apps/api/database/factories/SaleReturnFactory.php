<?php

namespace Database\Factories;

use App\Models\Organization;
use App\Models\Sale;
use App\Models\SaleReturn;
use Illuminate\Database\Eloquent\Factories\Factory;
use Ramsey\Uuid\Uuid;

/**
 * @extends Factory<SaleReturn>
 */
class SaleReturnFactory extends Factory
{
    protected $model = SaleReturn::class;

    public function definition(): array
    {
        return [
            'id' => Uuid::uuid7()->toString(),
            'organization_id' => Organization::factory(),
            'sale_id' => Sale::factory(),
            'return_number' => 1,
            'document_number' => 'SRT-000001',
            'status' => 'recorded',
            'refund_method' => 'cash',
            'currency' => 'NGN',
            'subtotal' => 250000,
            'discount_total' => 0,
            'tax_total' => 0,
            'refund_total' => 250000,
            'reason' => null,
            'returned_on' => now()->format('Y-m-d'),
            'returned_at' => now(),
        ];
    }
}
