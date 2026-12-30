<?php

namespace Database\Factories;

use App\Models\Customer;
use App\Models\InventoryLocation;
use App\Models\Organization;
use App\Models\Sale;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Ramsey\Uuid\Uuid;

/**
 * @extends Factory<Sale>
 */
class SaleFactory extends Factory
{
    protected $model = Sale::class;

    public function definition(): array
    {
        return [
            'id' => Uuid::uuid7()->toString(),
            'organization_id' => Organization::factory(),
            'customer_id' => null,
            'customer_name' => null,
            'cashier_id' => null,
            'location_id' => InventoryLocation::factory(),
            'sale_number' => 1,
            'document_number' => 'SALE-000001',
            'status' => 'finalized',
            'voided_at' => null,
            'payment_method' => 'cash',
            'currency' => 'NGN',
            'tax_rate_percent' => null,
            'tax_mode' => null,
            'subtotal' => 250000,
            'discount_total' => 0,
            'tax_total' => 0,
            'grand_total' => 250000,
            'amount_paid' => 300000,
            'change_due' => 50000,
            'sold_on' => now()->format('Y-m-d'),
            'sold_at' => now(),
            'note' => null,
        ];
    }

    public function forCustomer(Customer $customer): static
    {
        return $this->state(fn (): array => [
            'customer_id' => $customer->id,
            'customer_name' => $customer->name,
        ]);
    }

    public function forCashier(User $cashier): static
    {
        return $this->state(fn (): array => [
            'cashier_id' => $cashier->id,
        ]);
    }

    public function voided(): static
    {
        return $this->state(fn (): array => [
            'status' => 'voided',
            'voided_at' => now(),
        ]);
    }
}
