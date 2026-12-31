<?php

namespace Tests\Feature\Payments;

use App\Models\GoodsReceipt;
use App\Models\InventoryLocation;
use App\Models\JournalEntry;
use App\Models\Organization;
use App\Models\Sale;
use App\Models\Supplier;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\WithRbac;
use Tests\TestCase;

class SupplierPayoutTest extends TestCase
{
    use WithRbac;

    /**
     * @return array{0: Organization, 1: User, 2: Supplier, 3: GoodsReceipt}
     */
    protected function context(int $totalCost = 5000000): array
    {
        $organization = Organization::factory()->create();
        $user = User::factory()->create(['email_verified_at' => now()]);
        $this->createOrganizationAdmin($organization, $user);
        $supplier = Supplier::factory()->for($organization)->create();
        $location = InventoryLocation::factory()->for($organization)->create();
        $receipt = GoodsReceipt::factory()
            ->for($organization)
            ->forSupplier($supplier)
            ->atLocation($location)
            ->create(['total_cost' => $totalCost]);
        Sanctum::actingAs($user);

        return [$organization, $user, $supplier, $receipt];
    }

    private function payout(
        Organization $organization,
        GoodsReceipt $receipt,
        string $amount = '500.0000',
        ?string $supplierId = null,
        string $method = 'bank_transfer'
    ) {
        return $this->postJson(
            "/api/v1/organizations/{$organization->id}/payments",
            [
                'direction' => 'out',
                'method' => $method,
                'supplier_id' => $supplierId ?? $receipt->supplier_id,
                'allocations' => [['type' => 'goods_receipt', 'id' => $receipt->id, 'amount' => $amount]],
            ]
        );
    }

    public function test_a_supplier_payout_settles_a_goods_receipt(): void
    {
        [$organization, , $supplier, $receipt] = $this->context();

        $this->payout($organization, $receipt)->assertCreated()
            ->assertJsonPath('data.direction', 'out')
            ->assertJsonPath('data.method', 'bank_transfer')
            ->assertJsonPath('data.supplier_id', $supplier->id)
            ->assertJsonPath('data.amount', '500.0000')
            ->assertJsonPath('data.allocations.0.type', 'goods_receipt')
            ->assertJsonPath('data.allocations.0.document_id', $receipt->id);

        $this->assertDatabaseHas('payment_allocations', [
            'allocatable_type' => 'goods_receipt',
            'allocatable_id' => $receipt->id,
            'amount' => 5000000,
        ]);
    }

    public function test_a_supplier_payout_cannot_exceed_the_unsettled_balance(): void
    {
        [$organization, , , $receipt] = $this->context();

        $this->payout($organization, $receipt, '300.0000')->assertCreated();
        $this->payout($organization, $receipt, '300.0000')->assertStatus(422);

        $this->assertSame(1, JournalEntry::query()->where('organization_id', $organization->id)->count());
    }

    public function test_a_supplier_payout_must_match_the_receipt_supplier(): void
    {
        [$organization, , , $receipt] = $this->context();
        $otherSupplier = Supplier::factory()->for($organization)->create();

        $this->payout($organization, $receipt, '500.0000', $otherSupplier->id)->assertStatus(422);
    }

    public function test_a_receipt_cannot_settle_a_goods_receipt(): void
    {
        [$organization, , , $receipt] = $this->context();

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/payments",
            [
                'direction' => 'in',
                'allocations' => [['type' => 'goods_receipt', 'id' => $receipt->id, 'amount' => '500.0000']],
            ]
        )->assertStatus(422);
    }

    public function test_a_payout_cannot_settle_a_sale(): void
    {
        [$organization, , , $receipt] = $this->context();

        $sale = Sale::factory()->for($organization)->create(['grand_total' => 500000]);

        $this->postJson(
            "/api/v1/organizations/{$organization->id}/payments",
            [
                'direction' => 'out',
                'allocations' => [['type' => 'sale', 'id' => $sale->id, 'amount' => '100.0000']],
            ]
        )->assertStatus(422);
    }

    public function test_settleable_lists_the_outstanding_goods_receipt(): void
    {
        [$organization, , , $receipt] = $this->context();

        $this->getJson("/api/v1/organizations/{$organization->id}/payments/settleable?direction=out")
            ->assertOk()
            ->assertJsonPath('data.0.type', 'goods_receipt')
            ->assertJsonPath('data.0.document_number', $receipt->document_number)
            ->assertJsonPath('data.0.outstanding', '500.0000');

        $this->payout($organization, $receipt, '200.0000')->assertCreated();

        $this->getJson("/api/v1/organizations/{$organization->id}/payments/settleable?direction=out")
            ->assertOk()
            ->assertJsonPath('data.0.outstanding', '300.0000');
    }

    public function test_voiding_a_supplier_payout_releases_the_receipt_and_reverses_the_journal(): void
    {
        [$organization, , , $receipt] = $this->context();

        $paymentId = $this->payout($organization, $receipt)->assertCreated()->json('data.id');

        $this->postJson("/api/v1/organizations/{$organization->id}/payments/{$paymentId}/void")
            ->assertOk()
            ->assertJsonPath('data.status', 'voided');

        $this->getJson("/api/v1/organizations/{$organization->id}/payments/settleable?direction=out")
            ->assertOk()
            ->assertJsonPath('data.0.outstanding', '500.0000');

        $this->assertSame(2, JournalEntry::query()->where('organization_id', $organization->id)->count());
    }

    public function test_the_ledger_posts_a_payout_as_purchases_against_bank(): void
    {
        [$organization, , , $receipt] = $this->context();

        $this->payout($organization, $receipt, '500.0000', null, 'bank_transfer')->assertCreated();

        $entry = JournalEntry::query()
            ->where('organization_id', $organization->id)
            ->with('lines.account')
            ->firstOrFail();

        $this->assertSame('payment', $entry->source_type);
        $lines = $entry->lines->keyBy(fn ($line) => $line->account->code);

        $this->assertSame(5000000, $lines['5000']->debit);
        $this->assertSame(0, $lines['5000']->credit);
        $this->assertSame(5000000, $lines['1010']->credit);
        $this->assertSame(0, $lines['1010']->debit);
    }
}
