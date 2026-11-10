<?php

namespace Tests\Feature\Sales;

use App\Models\InventoryLocation;
use App\Models\Organization;
use App\Models\Product;
use App\Models\Sale;
use App\Models\TaxSetting;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\WithRbac;
use Tests\TestCase;

class SaleReturnTest extends TestCase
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
     * Complete a sale through the API and return its id and first line id.
     *
     * @return array{0: string, 1: string}
     */
    private function sell(Organization $organization, Product $product, InventoryLocation $location, array $overrides = []): array
    {
        $response = $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales",
            array_merge([
                'location_id' => $location->id,
                'lines' => [['product_id' => $product->id, 'quantity' => '2.500']],
                'payment_method' => 'cash',
                'amount_paid' => '30.0000',
            ], $overrides)
        )->assertCreated();

        return [$response->json('data.id'), $response->json('data.lines.0.id')];
    }

    public function test_a_full_return_refunds_the_sale_and_restores_the_stock(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();
        [$saleId, $lineId] = $this->sell($organization, $product, $location);

        $response = $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales/{$saleId}/returns",
            [
                'lines' => [['sale_line_id' => $lineId, 'quantity' => '2.500']],
                'refund_method' => 'cash',
                'reason' => 'Customer changed their mind',
            ]
        )->assertCreated();

        $response->assertJsonPath('data.document_number', 'SRT-000001')
            ->assertJsonPath('data.status', 'recorded')
            ->assertJsonPath('data.refund_method', 'cash')
            ->assertJsonPath('data.refund_total', '25.0000')
            ->assertJsonPath('data.subtotal', '25.0000')
            ->assertJsonPath('data.lines.0.quantity', '2.500')
            ->assertJsonPath('data.lines.0.line_total', '25.0000');

        $returnId = $response->json('data.id');

        $this->assertDatabaseHas('sale_returns', [
            'id' => $returnId,
            'organization_id' => $organization->id,
            'sale_id' => $saleId,
            'return_number' => 1,
            'document_number' => 'SRT-000001',
            'refund_total' => 250000,
        ]);

        // The stock came back through a return movement that references the
        // return, not a correction of the sale movement.
        $this->assertDatabaseHas('stock_movements', [
            'organization_id' => $organization->id,
            'product_id' => $product->id,
            'location_id' => $location->id,
            'type' => 'return',
            'quantity' => 2500,
            'reference' => $returnId,
            'corrects_movement_id' => null,
        ]);

        $this->assertDatabaseHas('stock_balances', [
            'product_id' => $product->id,
            'location_id' => $location->id,
            'quantity' => 0,
        ]);

        // The sale detail carries its returns.
        $this->getJson("/api/v1/organizations/{$organization->id}/sales/{$saleId}")
            ->assertOk()
            ->assertJsonPath('data.returns.0.id', $returnId)
            ->assertJsonPath('data.returns.0.refund_total', '25.0000');
    }

    public function test_a_partial_return_refunds_the_proportional_share_and_allows_the_rest(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();
        [$saleId, $lineId] = $this->sell($organization, $product, $location);

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales/{$saleId}/returns",
            ['lines' => [['sale_line_id' => $lineId, 'quantity' => '1.000']]]
        )->assertCreated()
            ->assertJsonPath('data.refund_total', '10.0000')
            ->assertJsonPath('data.lines.0.line_total', '10.0000');

        $this->assertDatabaseHas('stock_balances', [
            'product_id' => $product->id,
            'location_id' => $location->id,
            'quantity' => -1500,
        ]);

        // The remaining 1.500 may still come back.
        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales/{$saleId}/returns",
            ['lines' => [['sale_line_id' => $lineId, 'quantity' => '1.500']]]
        )->assertCreated()
            ->assertJsonPath('data.document_number', 'SRT-000002')
            ->assertJsonPath('data.refund_total', '15.0000');

        $this->assertDatabaseHas('stock_balances', [
            'product_id' => $product->id,
            'location_id' => $location->id,
            'quantity' => 0,
        ]);
    }

    public function test_a_return_may_not_exceed_what_remains_of_the_sold_line(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();
        [$saleId, $lineId] = $this->sell($organization, $product, $location);

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales/{$saleId}/returns",
            ['lines' => [['sale_line_id' => $lineId, 'quantity' => '1.000']]]
        )->assertCreated();

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales/{$saleId}/returns",
            ['lines' => [['sale_line_id' => $lineId, 'quantity' => '2.000']]]
        )->assertUnprocessable();

        $this->assertDatabaseCount('sale_returns', 1);
        $this->assertDatabaseCount('sale_return_lines', 1);
    }

    public function test_an_exclusive_tax_sale_refunds_the_tax_on_a_full_return(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();
        TaxSetting::factory()->vatExclusive()->for($organization)->create();

        [$saleId, $lineId] = $this->sell($organization, $product, $location);

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales/{$saleId}/returns",
            ['lines' => [['sale_line_id' => $lineId, 'quantity' => '2.500']]]
        )->assertCreated()
            ->assertJsonPath('data.subtotal', '25.0000')
            ->assertJsonPath('data.tax_total', '1.8750')
            ->assertJsonPath('data.refund_total', '26.8750');
    }

    public function test_a_non_stocked_line_returns_without_a_movement(): void
    {
        [$organization, , , $location] = $this->sellingContext();
        $service = Product::factory()->for($organization)->service()->withPrice(500000)->create(['name' => 'Phone Unlock']);

        [$saleId, $lineId] = $this->sell($organization, $service, $location, [
            'lines' => [['product_id' => $service->id, 'quantity' => '1.000']],
            'amount_paid' => '50.0000',
        ]);

        $returnId = $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales/{$saleId}/returns",
            ['lines' => [['sale_line_id' => $lineId, 'quantity' => '1.000']]]
        )->assertCreated()->assertJsonPath('data.refund_total', '50.0000')->json('data.id');

        $this->assertDatabaseMissing('stock_movements', ['reference' => $returnId]);
    }

    public function test_a_product_archived_after_the_sale_can_still_be_returned(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();
        [$saleId, $lineId] = $this->sell($organization, $product, $location);

        $product->forceFill(['archived_at' => now()])->save();

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales/{$saleId}/returns",
            ['lines' => [['sale_line_id' => $lineId, 'quantity' => '2.500']]]
        )->assertCreated();

        $this->assertDatabaseHas('stock_balances', [
            'product_id' => $product->id,
            'location_id' => $location->id,
            'quantity' => 0,
        ]);
    }

    public function test_a_voided_sale_cannot_be_returned(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();
        [$saleId, $lineId] = $this->sell($organization, $product, $location);

        $this->postJson("/api/v1/organizations/{$organization->id}/sales/{$saleId}/void")->assertOk();

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales/{$saleId}/returns",
            ['lines' => [['sale_line_id' => $lineId, 'quantity' => '1.000']]]
        )->assertUnprocessable();

        $this->assertDatabaseCount('sale_returns', 0);
    }

    public function test_a_sale_with_returns_cannot_be_voided(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();
        [$saleId, $lineId] = $this->sell($organization, $product, $location);

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales/{$saleId}/returns",
            ['lines' => [['sale_line_id' => $lineId, 'quantity' => '1.000']]]
        )->assertCreated();

        // Voiding would restore the returned stock a second time.
        $this->postJson("/api/v1/organizations/{$organization->id}/sales/{$saleId}/void")
            ->assertUnprocessable();

        $this->assertDatabaseHas('sales', ['id' => $saleId, 'status' => 'finalized']);
    }

    public function test_a_return_replays_idempotently(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();
        [$saleId, $lineId] = $this->sell($organization, $product, $location);

        $headers = ['Idempotency-Key' => 'return-key-1'];
        $payload = ['lines' => [['sale_line_id' => $lineId, 'quantity' => '1.000']]];

        $first = $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales/{$saleId}/returns",
            $payload,
            $headers
        )->assertCreated();
        $second = $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales/{$saleId}/returns",
            $payload,
            $headers
        )->assertCreated();

        $this->assertSame($first->json('data.id'), $second->json('data.id'));
        $this->assertDatabaseCount('sale_returns', 1);
        $this->assertDatabaseCount('stock_movements', 2); // one sale, one return
    }

    public function test_a_return_from_another_organization_is_not_visible_or_usable(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();
        [$saleId, $lineId] = $this->sell($organization, $product, $location);

        $other = Organization::factory()->create();
        $foreign = Sale::factory()->for($other)->create();

        $this->getJson("/api/v1/organizations/{$organization->id}/sales/{$foreign->id}/returns")
            ->assertNotFound();

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales/{$foreign->id}/returns",
            ['lines' => [['sale_line_id' => $lineId, 'quantity' => '1.000']]]
        )->assertNotFound();

        $this->assertDatabaseCount('sale_returns', 0);
    }

    public function test_a_member_can_view_returns_but_not_record_one(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();
        [$saleId, $lineId] = $this->sell($organization, $product, $location);

        $member = User::factory()->create(['email_verified_at' => now()]);
        $this->createOrganizationMember($organization, $member);
        Sanctum::actingAs($member);

        $this->getJson("/api/v1/organizations/{$organization->id}/sales/{$saleId}/returns")
            ->assertOk();

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales/{$saleId}/returns",
            ['lines' => [['sale_line_id' => $lineId, 'quantity' => '1.000']]]
        )->assertForbidden();

        $this->assertDatabaseCount('sale_returns', 0);
    }

    public function test_an_unverified_email_cannot_record_a_return(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();
        [$saleId, $lineId] = $this->sell($organization, $product, $location);

        $unverified = User::factory()->create(['email_verified_at' => null]);
        $this->createOrganizationAdmin($organization, $unverified);
        Sanctum::actingAs($unverified);

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales/{$saleId}/returns",
            ['lines' => [['sale_line_id' => $lineId, 'quantity' => '1.000']]]
        )->assertForbidden();

        $this->assertDatabaseCount('sale_returns', 0);
    }

    public function test_return_numbers_are_organization_sequential(): void
    {
        [$organization, , $product, $location] = $this->sellingContext();
        [$saleId, $lineId] = $this->sell($organization, $product, $location);

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales/{$saleId}/returns",
            ['lines' => [['sale_line_id' => $lineId, 'quantity' => '1.000']]]
        )->assertCreated()->assertJsonPath('data.document_number', 'SRT-000001');

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales/{$saleId}/returns",
            ['lines' => [['sale_line_id' => $lineId, 'quantity' => '1.000']]]
        )->assertCreated()->assertJsonPath('data.document_number', 'SRT-000002');

        $this->assertDatabaseHas('document_sequences', [
            'organization_id' => $organization->id,
            'document_type' => 'sale_return',
            'next_value' => 3,
        ]);
    }
}
