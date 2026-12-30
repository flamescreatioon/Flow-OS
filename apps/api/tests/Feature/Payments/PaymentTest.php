<?php

namespace Tests\Feature\Payments;

use App\Models\InventoryLocation;
use App\Models\Organization;
use App\Models\Payment;
use App\Models\Product;
use App\Models\Sale;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\WithRbac;
use Tests\TestCase;

class PaymentTest extends TestCase
{
    use WithRbac;

    /**
     * @return array{0: Organization, 1: User, 2: Product, 3: InventoryLocation}
     */
    protected function context(): array
    {
        $organization = Organization::factory()->create();
        $user = User::factory()->create(['email_verified_at' => now()]);
        $this->createOrganizationAdmin($organization, $user);
        $product = Product::factory()->for($organization)->stocked()->withPrice(100000)->create();
        $location = InventoryLocation::factory()->for($organization)->create();
        Sanctum::actingAs($user);

        return [$organization, $user, $product, $location];
    }

    /**
     * Complete a sale through the API and return its id and total.
     *
     * @return array{0: string, 1: string}
     */
    private function sell(Organization $organization, Product $product, InventoryLocation $location): array
    {
        $response = $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales",
            [
                'location_id' => $location->id,
                'lines' => [['product_id' => $product->id, 'quantity' => '2.500']],
                'payment_method' => 'cash',
                'amount_paid' => '30.0000',
            ]
        )->assertCreated();

        return [$response->json('data.id'), $response->json('data.grand_total')];
    }

    private function pay(Organization $organization, string $saleId, string $amount = '25.0000')
    {
        return $this->postJson(
            "/api/v1/organizations/{$organization->id}/payments",
            [
                'direction' => 'in',
                'method' => 'cash',
                'allocations' => [['type' => 'sale', 'id' => $saleId, 'amount' => $amount]],
            ]
        );
    }

    public function test_a_payment_records_an_allocation_against_a_sale(): void
    {
        [$organization, , $product, $location] = $this->context();
        [$saleId] = $this->sell($organization, $product, $location);

        $response = $this->pay($organization, $saleId)->assertCreated();

        $response->assertJsonPath('data.document_number', 'PAY-000001')
            ->assertJsonPath('data.status', 'recorded')
            ->assertJsonPath('data.direction', 'in')
            ->assertJsonPath('data.method', 'cash')
            ->assertJsonPath('data.amount', '25.0000')
            ->assertJsonPath('data.allocations.0.type', 'sale')
            ->assertJsonPath('data.allocations.0.document_id', $saleId)
            ->assertJsonPath('data.allocations.0.amount', '25.0000');

        $this->assertDatabaseHas('payment_allocations', [
            'payment_id' => $response->json('data.id'),
            'allocatable_type' => 'sale',
            'allocatable_id' => $saleId,
            'amount' => 250000,
        ]);
    }

    public function test_a_payment_total_is_the_sum_of_its_allocations(): void
    {
        [$organization, , $product, $location] = $this->context();
        [$saleId] = $this->sell($organization, $product, $location);

        $response = $this->postJson(
            "/api/v1/organizations/{$organization->id}/payments",
            [
                'direction' => 'in',
                'allocations' => [
                    ['type' => 'sale', 'id' => $saleId, 'amount' => '10.0000'],
                    ['type' => 'sale', 'id' => $saleId, 'amount' => '15.0000'],
                ],
            ]
        )->assertCreated();

        $response->assertJsonPath('data.amount', '25.0000');
    }

    public function test_an_allocation_beyond_the_unsettled_balance_is_rejected(): void
    {
        [$organization, , $product, $location] = $this->context();
        [$saleId] = $this->sell($organization, $product, $location);
        $this->pay($organization, $saleId, '25.0000')->assertCreated();

        $this->pay($organization, $saleId, '1.0000')->assertStatus(422);

        $this->assertSame(1, Payment::query()->where('organization_id', $organization->id)->count());
    }

    public function test_a_zero_allocation_is_rejected(): void
    {
        [$organization, , $product, $location] = $this->context();
        [$saleId] = $this->sell($organization, $product, $location);

        $this->pay($organization, $saleId, '0.0000')->assertStatus(422);
    }

    public function test_a_payment_cannot_settle_a_document_from_another_organization(): void
    {
        [$organization, , $product, $location] = $this->context();
        [$saleId] = $this->sell($organization, $product, $location);

        $other = Organization::factory()->create();
        $otherSale = Sale::factory()->for($other)->create();

        $this->pay($organization, $otherSale->id)->assertStatus(422);
        $this->assertDatabaseMissing('payments', ['organization_id' => $organization->id]);
    }

    public function test_voiding_a_payment_releases_its_settlement(): void
    {
        [$organization, , $product, $location] = $this->context();
        [$saleId] = $this->sell($organization, $product, $location);

        $paymentId = $this->pay($organization, $saleId, '25.0000')->assertCreated()->json('data.id');

        $this->postJson("/api/v1/organizations/{$organization->id}/payments/{$paymentId}/void")
            ->assertOk()
            ->assertJsonPath('data.status', 'voided');

        // The document is unsettled again, so the full balance can be paid.
        $this->pay($organization, $saleId, '25.0000')->assertCreated();
    }

    public function test_voiding_an_already_voided_payment_is_rejected(): void
    {
        [$organization, , $product, $location] = $this->context();
        [$saleId] = $this->sell($organization, $product, $location);
        $paymentId = $this->pay($organization, $saleId)->assertCreated()->json('data.id');

        $this->postJson("/api/v1/organizations/{$organization->id}/payments/{$paymentId}/void")->assertOk();
        $this->postJson("/api/v1/organizations/{$organization->id}/payments/{$paymentId}/void")->assertStatus(422);
    }

    public function test_a_payment_requires_the_payment_permission(): void
    {
        [$organization, , $product, $location] = $this->context();
        [$saleId] = $this->sell($organization, $product, $location);

        $outsider = User::factory()->create(['email_verified_at' => now()]);
        Sanctum::actingAs($outsider);

        $this->pay($organization, $saleId)->assertForbidden();
    }

    public function test_a_payment_is_listed_for_its_organization(): void
    {
        [$organization, , $product, $location] = $this->context();
        [$saleId] = $this->sell($organization, $product, $location);
        $this->pay($organization, $saleId)->assertCreated();

        $this->getJson("/api/v1/organizations/{$organization->id}/payments")
            ->assertOk()
            ->assertJsonPath('data.0.document_number', 'PAY-000001');
    }
}
