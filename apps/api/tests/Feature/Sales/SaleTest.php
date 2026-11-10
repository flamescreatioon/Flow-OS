<?php

namespace Tests\Feature\Sales;

use App\Models\Customer;
use App\Models\InventoryLocation;
use App\Models\Organization;
use App\Models\Product;
use App\Models\Sale;
use App\Models\SaleLine;
use App\Models\TaxSetting;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\WithRbac;
use Tests\TestCase;

class SaleTest extends TestCase
{
    use WithRbac;

    /**
     * @return array{0: Organization, 1: User, 2: Product, 3: InventoryLocation}
     */
    protected function sellingContext(): array
    {
        $organization = Organization::factory()->create();
        $user = User::factory()->create(['email_verified_at' => now()]);
        $this->createOrganizationAdmin($organization, $user);
        // The list price is 10.0000; selling 2.500 of it is 25.0000.
        $product = Product::factory()->for($organization)->stocked()->withPrice(100000)->create();
        $location = InventoryLocation::factory()->for($organization)->create();
        Sanctum::actingAs($user);

        return [$organization, $user, $product, $location];
    }

    /**
     * @return array<string, mixed>
     */
    private function salePayload(string $productId, string $locationId, array $overrides = []): array
    {
        return array_merge([
            'location_id' => $locationId,
            'lines' => [
                ['product_id' => $productId, 'quantity' => '2.500'],
            ],
            'payment_method' => 'cash',
            'amount_paid' => '30.0000',
        ], $overrides);
    }

    public function test_a_sale_is_finalized_with_a_number_and_change(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();

        $response = $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales",
            $this->salePayload($product->id, $location->id)
        )->assertCreated();

        $response->assertJsonPath('data.document_number', 'SALE-000001')
            ->assertJsonPath('data.status', 'finalized')
            ->assertJsonPath('data.payment_method', 'cash')
            ->assertJsonPath('data.subtotal', '25.0000')
            ->assertJsonPath('data.grand_total', '25.0000')
            ->assertJsonPath('data.amount_paid', '30.0000')
            ->assertJsonPath('data.change_due', '5.0000')
            ->assertJsonPath('data.sold_on', now()->format('Y-m-d'))
            ->assertJsonPath('data.lines.0.description', $product->name)
            // The unit price is the catalogue list price, resolved by the
            // server; the client never states a price.
            ->assertJsonPath('data.lines.0.unit_price', '10.0000')
            ->assertJsonPath('data.lines.0.quantity', '2.500')
            ->assertJsonPath('data.lines.0.line_total', '25.0000');

        $saleId = $response->json('data.id');

        $this->assertDatabaseHas('sales', [
            'organization_id' => $organization->id,
            'sale_number' => 1,
            'document_number' => 'SALE-000001',
            'subtotal' => 250000,
            'grand_total' => 250000,
            'amount_paid' => 300000,
            'change_due' => 50000,
        ]);

        // One sale movement carries the stock effect and points back at the
        // sale; the derived balance followed it.
        $this->assertDatabaseHas('stock_movements', [
            'organization_id' => $organization->id,
            'product_id' => $product->id,
            'location_id' => $location->id,
            'type' => 'sale',
            'quantity' => -2500,
            'reference' => $saleId,
        ]);

        $this->assertDatabaseHas('stock_balances', [
            'organization_id' => $organization->id,
            'product_id' => $product->id,
            'location_id' => $location->id,
            'quantity' => -2500,
        ]);

        // The line remembers its movement so a void can correct exactly it.
        $line = SaleLine::query()->where('sale_id', $saleId)->firstOrFail();
        $this->assertNotNull($line->stock_movement_id);
    }

    public function test_a_walk_in_sale_has_no_customer_and_an_attached_customer_is_snapshotted(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales",
            $this->salePayload($product->id, $location->id)
        )->assertCreated()->assertJsonPath('data.customer_name', null);

        $customer = Customer::factory()->for($organization)->create(['name' => 'Mama Nkechi']);

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales",
            $this->salePayload($product->id, $location->id, ['customer_id' => $customer->id])
        )->assertCreated()->assertJsonPath('data.customer_name', 'Mama Nkechi');

        $this->assertDatabaseHas('sales', [
            'organization_id' => $organization->id,
            'customer_id' => $customer->id,
            'customer_name' => 'Mama Nkechi',
        ]);
    }

    public function test_an_exclusive_tax_setting_is_snapshotted_into_the_sale(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();
        TaxSetting::factory()->vatExclusive()->for($organization)->create();

        // 25.0000 plus 7.5% tax: 1.8750 tax, 26.8750 grand, 3.1250 change.
        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales",
            $this->salePayload($product->id, $location->id)
        )->assertCreated()
            ->assertJsonPath('data.tax_mode', 'exclusive')
            ->assertJsonPath('data.tax_rate_percent', '7.5000')
            ->assertJsonPath('data.tax_total', '1.8750')
            ->assertJsonPath('data.grand_total', '26.8750')
            ->assertJsonPath('data.change_due', '3.1250')
            ->assertJsonPath('data.lines.0.tax_amount', '1.8750');

        $this->assertDatabaseHas('sales', [
            'organization_id' => $organization->id,
            'tax_rate_percent' => 75000,
            'tax_total' => 18750,
            'grand_total' => 268750,
        ]);
    }

    public function test_a_non_stocked_product_is_sold_without_a_movement(): void
    {
        [$organization, , , $location] = $this->sellingContext();
        $service = Product::factory()->for($organization)->service()->withPrice(500000)->create(['name' => 'Phone Unlock']);

        // 1.000 x 50.0000 = 50.0000.
        $saleId = $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales",
            $this->salePayload($service->id, $location->id, [
                'lines' => [
                    ['product_id' => $service->id, 'quantity' => '1.000'],
                ],
                'amount_paid' => '50.0000',
            ])
        )->assertCreated()->assertJsonPath('data.grand_total', '50.0000')->json('data.id');

        $this->assertDatabaseHas('sale_lines', [
            'sale_id' => $saleId,
            'product_id' => $service->id,
            'line_total' => 500000,
        ]);

        $this->assertDatabaseMissing('stock_movements', ['reference' => $saleId]);

        $line = SaleLine::query()->where('sale_id', $saleId)->firstOrFail();
        $this->assertNull($line->stock_movement_id);
    }

    public function test_voiding_a_sale_restores_the_stock_through_correcting_movements(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();

        $saleId = $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales",
            $this->salePayload($product->id, $location->id)
        )->assertCreated()->json('data.id');

        $original = SaleLine::query()->where('sale_id', $saleId)->firstOrFail()->stock_movement_id;

        $this->postJson("/api/v1/organizations/{$organization->id}/sales/{$saleId}/void")
            ->assertOk()
            ->assertJsonPath('data.status', 'voided');

        // The stock came back through a return movement that corrects the
        // exact movement the sale created.
        $this->assertDatabaseHas('stock_movements', [
            'organization_id' => $organization->id,
            'product_id' => $product->id,
            'location_id' => $location->id,
            'type' => 'return',
            'quantity' => 2500,
            'corrects_movement_id' => $original,
            'reference' => $saleId,
        ]);

        $this->assertDatabaseHas('stock_balances', [
            'product_id' => $product->id,
            'location_id' => $location->id,
            'quantity' => 0,
        ]);

        $this->assertDatabaseHas('sales', [
            'id' => $saleId,
            'status' => 'voided',
        ]);

        // Void is terminal, and there is no update or delete path.
        $this->postJson("/api/v1/organizations/{$organization->id}/sales/{$saleId}/void")
            ->assertUnprocessable();

        $this->deleteJson("/api/v1/organizations/{$organization->id}/sales/{$saleId}")
            ->assertMethodNotAllowed();
    }

    public function test_a_sale_whose_product_was_archived_afterwards_can_still_be_voided(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();

        $saleId = $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales",
            $this->salePayload($product->id, $location->id)
        )->assertCreated()->json('data.id');

        $product->forceFill(['archived_at' => now()])->save();

        // A correction restores the truth about stock that already moved, so
        // the archived product does not block the refund of the stock.
        $this->postJson("/api/v1/organizations/{$organization->id}/sales/{$saleId}/void")
            ->assertOk()
            ->assertJsonPath('data.status', 'voided');

        $this->assertDatabaseHas('stock_balances', [
            'product_id' => $product->id,
            'location_id' => $location->id,
            'quantity' => 0,
        ]);
    }

    public function test_an_underpayment_is_rejected_and_writes_nothing(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales",
            $this->salePayload($product->id, $location->id, ['amount_paid' => '20.0000'])
        )->assertUnprocessable();

        $this->assertDatabaseCount('sales', 0);
        $this->assertDatabaseCount('sale_lines', 0);
        $this->assertDatabaseCount('stock_movements', 0);
    }

    public function test_a_discount_may_not_exceed_the_line_amount(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales",
            $this->salePayload($product->id, $location->id, [
                'lines' => [
                    ['product_id' => $product->id, 'quantity' => '1.000', 'discount' => '11.0000'],
                ],
            ])
        )->assertUnprocessable();

        $this->assertDatabaseCount('sales', 0);
    }

    public function test_sale_numbers_are_organization_sequential(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales",
            $this->salePayload($product->id, $location->id)
        )->assertCreated()->assertJsonPath('data.document_number', 'SALE-000001');

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales",
            $this->salePayload($product->id, $location->id)
        )->assertCreated()->assertJsonPath('data.document_number', 'SALE-000002');

        $this->assertDatabaseHas('document_sequences', [
            'organization_id' => $organization->id,
            'document_type' => 'sale',
            'next_value' => 3,
        ]);
    }

    public function test_a_sale_replays_idempotently(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();
        $headers = ['Idempotency-Key' => 'sale-key-1'];
        $payload = $this->salePayload($product->id, $location->id);

        $first = $this->postJson("/api/v1/organizations/{$organization->id}/sales", $payload, $headers)
            ->assertCreated();
        $second = $this->postJson("/api/v1/organizations/{$organization->id}/sales", $payload, $headers)
            ->assertCreated();

        $this->assertSame($first->json('data.id'), $second->json('data.id'));
        $this->assertDatabaseCount('sales', 1);
        // The replay must not sell the stock twice.
        $this->assertDatabaseCount('stock_movements', 1);
    }

    public function test_an_archived_product_cannot_be_sold(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();
        $product->forceFill(['archived_at' => now()])->save();

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales",
            $this->salePayload($product->id, $location->id)
        )->assertUnprocessable();

        $this->assertDatabaseCount('sales', 0);
    }

    public function test_a_sale_from_another_organization_is_not_visible_or_usable(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();

        $other = Organization::factory()->create();
        $foreign = Sale::factory()->for($other)->create();

        $this->getJson("/api/v1/organizations/{$organization->id}/sales/{$foreign->id}")
            ->assertNotFound();

        $this->postJson("/api/v1/organizations/{$organization->id}/sales/{$foreign->id}/void")
            ->assertNotFound();

        $foreignProduct = Product::factory()->create();
        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales",
            $this->salePayload($foreignProduct->id, $location->id)
        )->assertUnprocessable();

        $foreignLocation = InventoryLocation::factory()->create();
        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales",
            $this->salePayload($product->id, $foreignLocation->id)
        )->assertUnprocessable();

        $this->assertDatabaseCount('sales', 1);
    }

    public function test_sales_are_filtered_by_status_and_day(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();

        $finalizedId = $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales",
            $this->salePayload($product->id, $location->id)
        )->assertCreated()->json('data.id');

        $voided = Sale::factory()->for($organization)->voided()->create([
            'sale_number' => 99,
            'document_number' => 'SALE-000099',
            'sold_on' => now()->subDay()->format('Y-m-d'),
        ]);

        $this->getJson("/api/v1/organizations/{$organization->id}/sales?status=finalized")
            ->assertOk()
            ->assertJsonPath('data.0.id', $finalizedId);

        $this->getJson("/api/v1/organizations/{$organization->id}/sales?status=voided")
            ->assertOk()
            ->assertJsonPath('data.0.id', $voided->id);

        $this->getJson('/api/v1/organizations/'.$organization->id.'/sales?sold_on='.now()->format('Y-m-d'))
            ->assertOk()
            ->assertJsonCount(1, 'data');
    }

    public function test_a_member_can_sell_and_view_but_not_void(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();
        $member = User::factory()->create(['email_verified_at' => now()]);
        $this->createOrganizationMember($organization, $member);
        Sanctum::actingAs($member);

        $this->getJson("/api/v1/organizations/{$organization->id}/sales")->assertOk();

        // Selling is the point of the member role at the counter.
        $saleId = $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales",
            $this->salePayload($product->id, $location->id)
        )->assertCreated()->json('data.id');

        $this->postJson("/api/v1/organizations/{$organization->id}/sales/{$saleId}/void")
            ->assertForbidden();

        $this->assertDatabaseHas('sales', ['id' => $saleId, 'status' => 'finalized']);
    }

    public function test_an_unverified_email_cannot_complete_a_sale(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();
        $unverified = User::factory()->create(['email_verified_at' => null]);
        $this->createOrganizationAdmin($organization, $unverified);
        Sanctum::actingAs($unverified);

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales",
            $this->salePayload($product->id, $location->id)
        )->assertForbidden();

        $this->assertDatabaseCount('sales', 0);
    }
}
