<?php

namespace Tests\Feature\Accounting;

use App\Models\InventoryLocation;
use App\Models\JournalEntry;
use App\Models\Organization;
use App\Models\Product;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\WithRbac;
use Tests\TestCase;

class LedgerTest extends TestCase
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

    private function sell(Organization $organization, Product $product, InventoryLocation $location): string
    {
        return $this->postJson(
            "/api/v1/organizations/{$organization->id}/sales",
            [
                'location_id' => $location->id,
                'lines' => [['product_id' => $product->id, 'quantity' => '2.500']],
                'payment_method' => 'cash',
                'amount_paid' => '30.0000',
            ]
        )->assertCreated()->json('data.id');
    }

    private function pay(Organization $organization, string $saleId, string $amount = '25.0000', string $method = 'cash')
    {
        return $this->postJson(
            "/api/v1/organizations/{$organization->id}/payments",
            [
                'direction' => 'in',
                'method' => $method,
                'allocations' => [['type' => 'sale', 'id' => $saleId, 'amount' => $amount]],
            ]
        );
    }

    public function test_recording_a_receipt_posts_a_balanced_journal_entry(): void
    {
        [$organization, , $product, $location] = $this->context();
        $saleId = $this->sell($organization, $product, $location);

        $paymentId = $this->pay($organization, $saleId)->assertCreated()->json('data.id');

        $entry = JournalEntry::query()
            ->where('organization_id', $organization->id)
            ->where('source_type', 'payment')
            ->where('source_id', $paymentId)
            ->with('lines.account')
            ->firstOrFail();

        $this->assertSame('JE-000001', $entry->document_number);

        $lines = $entry->lines->keyBy(fn ($line) => $line->account->code);
        $this->assertSame(250000, $lines['1000']->debit);
        $this->assertSame(250000, $lines['4000']->credit);

        $debits = $entry->lines->sum('debit');
        $credits = $entry->lines->sum('credit');
        $this->assertSame($debits, $credits);
    }

    public function test_voiding_a_payment_posts_a_reversing_entry(): void
    {
        [$organization, , $product, $location] = $this->context();
        $saleId = $this->sell($organization, $product, $location);
        $paymentId = $this->pay($organization, $saleId)->assertCreated()->json('data.id');

        $this->postJson("/api/v1/organizations/{$organization->id}/payments/{$paymentId}/void")->assertOk();

        $original = JournalEntry::query()
            ->where('organization_id', $organization->id)
            ->where('source_type', 'payment')
            ->firstOrFail();

        $reversal = JournalEntry::query()
            ->where('organization_id', $organization->id)
            ->where('source_type', 'payment_reversal')
            ->with('lines.account')
            ->firstOrFail();

        $this->assertSame($original->id, $reversal->reverses_journal_entry_id);

        $lines = $reversal->lines->keyBy(fn ($line) => $line->account->code);
        $this->assertSame(250000, $lines['1000']->credit);
        $this->assertSame(250000, $lines['4000']->debit);
    }

    public function test_account_balances_are_derived_from_journal_lines(): void
    {
        [$organization, , $product, $location] = $this->context();
        $saleId = $this->sell($organization, $product, $location);
        $this->pay($organization, $saleId, '25.0000', 'bank_transfer')->assertCreated();

        $this->getJson("/api/v1/organizations/{$organization->id}/ledger/accounts")
            ->assertOk()
            ->assertJsonFragment([
                'code' => '1010',
                'debit_total' => '25.0000',
                'credit_total' => '0.0000',
                'balance' => '25.0000',
            ])
            ->assertJsonFragment([
                'code' => '4000',
                'debit_total' => '0.0000',
                'credit_total' => '25.0000',
                'balance' => '25.0000',
            ]);
    }

    public function test_journal_entries_are_listed_for_the_organization(): void
    {
        [$organization, , $product, $location] = $this->context();
        $saleId = $this->sell($organization, $product, $location);
        $this->pay($organization, $saleId)->assertCreated();

        $this->getJson("/api/v1/organizations/{$organization->id}/journal-entries")
            ->assertOk()
            ->assertJsonPath('data.0.document_number', 'JE-000001')
            ->assertJsonPath('data.0.source_type', 'payment');
    }

    public function test_the_ledger_requires_the_ledger_permission(): void
    {
        [$organization] = $this->context();

        $outsider = User::factory()->create(['email_verified_at' => now()]);
        Sanctum::actingAs($outsider);

        $this->getJson("/api/v1/organizations/{$organization->id}/ledger/accounts")->assertForbidden();
        $this->getJson("/api/v1/organizations/{$organization->id}/journal-entries")->assertForbidden();
    }
}
