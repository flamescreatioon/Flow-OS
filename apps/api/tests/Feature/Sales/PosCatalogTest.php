<?php

namespace Tests\Feature\Sales;

use App\Models\Category;
use App\Models\InventoryLocation;
use App\Models\Organization;
use App\Models\Product;
use App\Models\StockBalance;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\WithRbac;
use Tests\TestCase;

class PosCatalogTest extends TestCase
{
    use WithRbac;

    /**
     * @return array{0: Organization, 1: User, 2: InventoryLocation}
     */
    protected function catalogContext(): array
    {
        $organization = Organization::factory()->create();
        $user = User::factory()->create(['email_verified_at' => now()]);
        $this->createOrganizationAdmin($organization, $user);
        $location = InventoryLocation::factory()->for($organization)->create();
        Sanctum::actingAs($user);

        return [$organization, $user, $location];
    }

    private function catalogUrl(Organization $organization, InventoryLocation $location, string $query = ''): string
    {
        return "/api/v1/organizations/{$organization->id}/pos/catalog?location_id={$location->id}".$query;
    }

    public function test_the_catalog_lists_live_products_with_price_and_availability(): void
    {
        [$organization, , $location] = $this->catalogContext();

        $product = Product::factory()->for($organization)->stocked()->withPrice(100000)->create(['name' => 'Indomie', 'sku' => 'IND-001']);
        StockBalance::factory()->for($organization)->create([
            'product_id' => $product->id,
            'location_id' => $location->id,
            'quantity' => 42500,
        ]);

        $service = Product::factory()->for($organization)->service()->withPrice(500000)->create(['name' => 'Phone Unlock']);

        $this->getJson($this->catalogUrl($organization, $location))
            ->assertOk()
            ->assertJsonPath('data.0.name', 'Indomie')
            ->assertJsonPath('data.0.price', '10.0000')
            ->assertJsonPath('data.0.available_quantity', '42.500')
            // A service has no stock to show.
            ->assertJsonPath('data.1.available_quantity', null);
    }

    public function test_the_catalog_searches_name_and_sku_and_filters_by_category(): void
    {
        [$organization, , $location] = $this->catalogContext();

        $category = Category::factory()->for($organization)->create();
        $hitByName = Product::factory()->for($organization)->create(['name' => 'Golden Penny Semovita', 'sku' => 'GP-001']);
        $hitBySku = Product::factory()->for($organization)->create(['name' => 'Semovita Brand X', 'sku' => 'SEMO-9']);
        $other = Product::factory()->for($organization)->create(['name' => 'Milo Refill', 'sku' => 'MI-77']);
        $categorised = Product::factory()->for($organization)->create(['name' => 'Indomie', 'category_id' => $category->id]);

        $this->getJson($this->catalogUrl($organization, $location, '&search=semovita'))
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->getJson($this->catalogUrl($organization, $location, "&category_id={$category->id}"))
            ->assertOk()
            ->assertJsonPath('data.0.id', $categorised->id);

        $this->assertNotNull($hitByName);
        $this->assertNotNull($hitBySku);
        $this->assertNotNull($other);
    }

    public function test_the_catalog_hides_archived_products_and_other_locations_stock(): void
    {
        [$organization, , $location] = $this->catalogContext();
        $elsewhere = InventoryLocation::factory()->for($organization)->create();

        $product = Product::factory()->for($organization)->stocked()->create();
        // Stock exists, but at another location.
        StockBalance::factory()->for($organization)->create([
            'product_id' => $product->id,
            'location_id' => $elsewhere->id,
            'quantity' => 1000,
        ]);

        Product::factory()->for($organization)->archived()->create();

        $body = $this->getJson($this->catalogUrl($organization, $location))
            ->assertOk()
            ->assertJsonCount(1, 'data');

        // No balance at this location reads as zero available.
        $body->assertJsonPath('data.0.available_quantity', '0.000');
    }

    public function test_the_catalog_requires_a_location_of_the_organization(): void
    {
        [$organization] = $this->catalogContext();

        $this->getJson("/api/v1/organizations/{$organization->id}/pos/catalog")
            ->assertUnprocessable();

        $foreignLocation = InventoryLocation::factory()->create();
        $this->getJson("/api/v1/organizations/{$organization->id}/pos/catalog?location_id={$foreignLocation->id}")
            ->assertUnprocessable();
    }

    public function test_a_member_can_browse_the_catalog(): void
    {
        [$organization, , $location] = $this->catalogContext();
        Product::factory()->for($organization)->create();
        $member = User::factory()->create(['email_verified_at' => now()]);
        $this->createOrganizationMember($organization, $member);
        Sanctum::actingAs($member);

        $this->getJson($this->catalogUrl($organization, $location))
            ->assertOk()
            ->assertJsonCount(1, 'data');
    }

    public function test_the_catalog_finds_a_product_by_its_barcode(): void
    {
        [$organization, , $location] = $this->catalogContext();

        $scanned = Product::factory()->for($organization)->stocked()->create([
            'name' => 'Peak Milk 170g',
            'barcode' => '5901234123457',
        ]);
        Product::factory()->for($organization)->create(['name' => 'Milo Refill']);

        // A barcode gun types the code into the same search box as a name.
        $this->getJson($this->catalogUrl($organization, $location, '&search=5901234123457'))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $scanned->id)
            ->assertJsonPath('data.0.barcode', '5901234123457');
    }
}
