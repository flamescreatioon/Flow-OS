<?php

namespace Tests\Feature\Inventory;

use App\Models\InventoryLocation;
use App\Models\Organization;
use App\Models\Product;
use App\Models\StockBalance;
use App\Models\StockMovement;
use App\Models\UnitOfMeasure;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\WithRbac;
use Tests\TestCase;

class LowStockTest extends TestCase
{
    use WithRbac;

    /**
     * @return array{0: Organization, 1: Product, 2: InventoryLocation}
     */
    protected function lowStockContext(array $productAttributes = []): array
    {
        $organization = Organization::factory()->create();
        $user = User::factory()->create(['email_verified_at' => now()]);
        $this->createOrganizationAdmin($organization, $user);
        $unit = UnitOfMeasure::factory()->for($organization)->withPrecision(3)->create();
        $location = InventoryLocation::factory()->for($organization)->create();
        $product = Product::factory()
            ->for($organization)
            ->withUnit($unit)
            ->stocked()
            ->create(array_merge(['reorder_point' => 10000], $productAttributes));
        Sanctum::actingAs($user);

        return [$organization, $product, $location];
    }

    private function setOnHand(
        Organization $organization,
        Product $product,
        InventoryLocation $location,
        int $scaledQuantity
    ): void {
        StockBalance::factory()->for($organization)->create([
            'product_id' => $product->id,
            'location_id' => $location->id,
            'quantity' => $scaledQuantity,
        ]);
    }

    private function lowStockUrl(Organization $organization): string
    {
        return "/api/v1/organizations/{$organization->id}/low-stock";
    }

    public function test_a_product_below_its_reorder_point_is_reported_with_a_shortfall(): void
    {
        [$organization, $product, $location] = $this->lowStockContext();

        $this->setOnHand($organization, $product, $location, 2500);

        $this->getJson($this->lowStockUrl($organization))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $product->id)
            ->assertJsonPath('data.0.quantity', '2.500')
            ->assertJsonPath('data.0.reorder_point', '10.000')
            // The shortfall reaches the reorder point, not zero.
            ->assertJsonPath('data.0.shortfall', '7.500');
    }

    public function test_a_product_at_or_above_its_reorder_point_is_not_reported(): void
    {
        [$organization, $product, $location] = $this->lowStockContext();

        $this->setOnHand($organization, $product, $location, 10000);

        $this->getJson($this->lowStockUrl($organization))
            ->assertOk()
            ->assertJsonCount(0, 'data');

        $product->stockBalances()->update(['quantity' => 15000]);

        $this->getJson($this->lowStockUrl($organization))
            ->assertOk()
            ->assertJsonCount(0, 'data');
    }

    public function test_a_watched_product_with_no_stock_is_low(): void
    {
        [$organization] = $this->lowStockContext();

        $this->getJson($this->lowStockUrl($organization))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.quantity', '0.000')
            ->assertJsonPath('data.0.shortfall', '10.000');
    }

    public function test_an_unwatched_product_is_never_low(): void
    {
        [$organization, $product, $location] = $this->lowStockContext(['reorder_point' => null]);

        $this->setOnHand($organization, $product, $location, 0);

        $this->getJson($this->lowStockUrl($organization))
            ->assertOk()
            ->assertJsonCount(0, 'data');
    }

    public function test_only_live_stocked_products_can_be_low(): void
    {
        [$organization] = $this->lowStockContext(['reorder_point' => null]);

        // An archived product keeps its policy but drops out of the report.
        Product::factory()->for($organization)->stocked()->archived()->create([
            'reorder_point' => 10000,
        ]);

        // A service has no quantity to be low on.
        Product::factory()->for($organization)->service()->create([
            'reorder_point' => 10000,
        ]);

        $this->getJson($this->lowStockUrl($organization))
            ->assertOk()
            ->assertJsonCount(0, 'data');
    }

    public function test_low_stock_is_scoped_to_the_organization(): void
    {
        [$organization] = $this->lowStockContext(['reorder_point' => null]);

        // Another organization's low product must not appear.
        $other = Organization::factory()->create();
        $otherUnit = UnitOfMeasure::factory()->for($other)->create();
        Product::factory()
            ->for($other)
            ->withUnit($otherUnit)
            ->stocked()
            ->create(['reorder_point' => 10000]);

        $this->getJson($this->lowStockUrl($organization))
            ->assertOk()
            ->assertJsonCount(0, 'data');
    }

    public function test_the_last_cost_comes_from_the_most_recent_valued_movement(): void
    {
        [$organization, $product, $location] = $this->lowStockContext();

        StockMovement::query()->create([
            'organization_id' => $organization->id,
            'product_id' => $product->id,
            'location_id' => $location->id,
            'type' => 'receipt',
            'quantity' => 1000,
            'unit_cost' => 1000000,
            'occurred_at' => now()->subDay(),
            'created_at' => now()->subDay(),
            'updated_at' => now()->subDay(),
        ]);

        StockMovement::query()->create([
            'organization_id' => $organization->id,
            'product_id' => $product->id,
            'location_id' => $location->id,
            'type' => 'receipt',
            'quantity' => 1000,
            'unit_cost' => 1200000,
            'occurred_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->getJson($this->lowStockUrl($organization))
            ->assertOk()
            ->assertJsonPath('data.0.last_unit_cost', '120.0000');
    }

    public function test_a_product_without_a_valued_movement_reports_no_last_cost(): void
    {
        [$organization] = $this->lowStockContext();

        $this->getJson($this->lowStockUrl($organization))
            ->assertOk()
            ->assertJsonPath('data.0.last_unit_cost', null);
    }

    public function test_a_member_may_read_low_stock(): void
    {
        [$organization] = $this->lowStockContext();

        $member = User::factory()->create(['email_verified_at' => now()]);
        $this->createOrganizationMember($organization, $member);
        Sanctum::actingAs($member);

        $this->getJson($this->lowStockUrl($organization))->assertOk();
    }

    public function test_a_user_without_a_membership_cannot_read_low_stock(): void
    {
        [$organization] = $this->lowStockContext();

        Sanctum::actingAs(User::factory()->create(['email_verified_at' => now()]));

        $this->getJson($this->lowStockUrl($organization))->assertForbidden();
    }
}
