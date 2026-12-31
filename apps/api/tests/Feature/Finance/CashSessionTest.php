<?php

namespace Tests\Feature\Finance;

use App\Models\ExpenseCategory;
use App\Models\InventoryLocation;
use App\Models\Organization;
use App\Models\Product;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\WithRbac;
use Tests\TestCase;

class CashSessionTest extends TestCase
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

    private function open(Organization $organization, string $openingFloat = '10.0000')
    {
        return $this->postJson(
            "/api/v1/organizations/{$organization->id}/cash-sessions",
            ['opening_float' => $openingFloat]
        );
    }

    private function sell(
        Organization $organization,
        Product $product,
        InventoryLocation $location,
        string $paymentMethod = 'cash'
    ): string {
        return $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales",
            [
                'location_id' => $location->id,
                'lines' => [['product_id' => $product->id, 'quantity' => '2.500']],
                'payment_method' => $paymentMethod,
                'amount_paid' => '30.0000',
            ]
        )->assertCreated()->json('data.id');
    }

    public function test_opening_a_cash_session_records_the_float_as_expected_cash(): void
    {
        [$organization] = $this->context();

        $this->open($organization)->assertCreated()
            ->assertJsonPath('data.document_number', 'CSH-000001')
            ->assertJsonPath('data.status', 'open')
            ->assertJsonPath('data.opening_float', '10.0000')
            ->assertJsonPath('data.expected_cash', '10.0000')
            ->assertJsonPath('data.counted_cash', null)
            ->assertJsonPath('data.variance', null);
    }

    public function test_closing_a_session_derives_expected_cash_and_variance(): void
    {
        [$organization, , $product, $location] = $this->context();
        $sessionId = $this->open($organization)->assertCreated()->json('data.id');

        // A 25.0000 cash sale plus a 5.0000 cash receipt both land in the till.
        $saleId = $this->sell($organization, $product, $location, 'cash');
        $this->postJson(
            "/api/v1/organizations/{$organization->id}/payments",
            [
                'direction' => 'in',
                'method' => 'cash',
                'allocations' => [['type' => 'sale', 'id' => $saleId, 'amount' => '5.0000']],
            ]
        )->assertCreated();

        // A non-cash sale does not touch the till.
        $this->sell($organization, $product, $location, 'bank_transfer');

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/cash-sessions/{$sessionId}/close",
            ['counted_cash' => '41.0000']
        )->assertOk()
            ->assertJsonPath('data.status', 'closed')
            ->assertJsonPath('data.expected_cash', '40.0000')
            ->assertJsonPath('data.counted_cash', '41.0000')
            ->assertJsonPath('data.variance', '1.0000');
    }

    public function test_only_one_cash_session_can_be_open_at_a_time(): void
    {
        [$organization] = $this->context();
        $this->open($organization)->assertCreated();

        $this->open($organization)->assertStatus(422);
    }

    public function test_a_closed_session_cannot_be_closed_again(): void
    {
        [$organization] = $this->context();
        $sessionId = $this->open($organization)->assertCreated()->json('data.id');

        $this->postJson("/api/v1/organizations/{$organization->id}/cash-sessions/{$sessionId}/close", ['counted_cash' => '10.0000'])
            ->assertOk();
        $this->postJson("/api/v1/organizations/{$organization->id}/cash-sessions/{$sessionId}/close", ['counted_cash' => '10.0000'])
            ->assertStatus(422);
    }

    public function test_a_voided_cash_payment_does_not_count_toward_expected_cash(): void
    {
        [$organization, , $product, $location] = $this->context();
        $sessionId = $this->open($organization)->assertCreated()->json('data.id');
        $saleId = $this->sell($organization, $product, $location, 'bank_transfer');

        $paymentId = $this->postJson(
            "/api/v1/organizations/{$organization->id}/payments",
            [
                'direction' => 'in',
                'method' => 'cash',
                'allocations' => [['type' => 'sale', 'id' => $saleId, 'amount' => '5.0000']],
            ]
        )->assertCreated()->json('data.id');

        $this->postJson("/api/v1/organizations/{$organization->id}/payments/{$paymentId}/void")->assertOk();

        $this->getJson("/api/v1/organizations/{$organization->id}/cash-sessions/{$sessionId}")
            ->assertOk()
            ->assertJsonPath('data.expected_cash', '10.0000');
    }

    public function test_cash_sessions_require_the_cash_session_permission(): void
    {
        [$organization] = $this->context();

        $outsider = User::factory()->create(['email_verified_at' => now()]);
        Sanctum::actingAs($outsider);

        $this->getJson("/api/v1/organizations/{$organization->id}/cash-sessions")->assertForbidden();
        $this->open($organization)->assertForbidden();
    }

    public function test_cash_sessions_are_listed_for_the_organization(): void
    {
        [$organization] = $this->context();
        $this->open($organization)->assertCreated();

        $this->getJson("/api/v1/organizations/{$organization->id}/cash-sessions")
            ->assertOk()
            ->assertJsonPath('data.0.document_number', 'CSH-000001')
            ->assertJsonPath('data.0.status', 'open');
    }

    public function test_a_cash_expense_leaves_the_till_and_a_voided_one_does_not(): void
    {
        [$organization] = $this->context();
        $category = ExpenseCategory::factory()->for($organization)->create();
        $sessionId = $this->open($organization)->assertCreated()->json('data.id');

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/expenses",
            [
                'expense_category_id' => $category->id,
                'description' => 'Fuel for delivery bike',
                'amount' => '3.0000',
                'payment_method' => 'cash',
            ]
        )->assertCreated();

        // A non-cash expense never touches the till.
        $this->postJson(
            "/api/v1/organizations/{$organization->id}/expenses",
            [
                'expense_category_id' => $category->id,
                'description' => 'Monthly internet',
                'amount' => '7.0000',
                'payment_method' => 'bank_transfer',
            ]
        )->assertCreated();

        $this->getJson("/api/v1/organizations/{$organization->id}/cash-sessions/{$sessionId}")
            ->assertOk()
            ->assertJsonPath('data.expected_cash', '7.0000');

        $voidId = $this->postJson(
            "/api/v1/organizations/{$organization->id}/expenses",
            [
                'expense_category_id' => $category->id,
                'description' => 'Refunded fuel',
                'amount' => '2.0000',
                'payment_method' => 'cash',
            ]
        )->assertCreated()->json('data.id');

        $this->getJson("/api/v1/organizations/{$organization->id}/cash-sessions/{$sessionId}")
            ->assertJsonPath('data.expected_cash', '5.0000');

        $this->postJson("/api/v1/organizations/{$organization->id}/expenses/{$voidId}/void")->assertOk();

        $this->getJson("/api/v1/organizations/{$organization->id}/cash-sessions/{$sessionId}")
            ->assertJsonPath('data.expected_cash', '7.0000');
    }
}
