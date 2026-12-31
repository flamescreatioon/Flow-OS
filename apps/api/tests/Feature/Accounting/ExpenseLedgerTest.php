<?php

namespace Tests\Feature\Accounting;

use App\Models\ExpenseCategory;
use App\Models\JournalEntry;
use App\Models\Organization;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\WithRbac;
use Tests\TestCase;

class ExpenseLedgerTest extends TestCase
{
    use WithRbac;

    /**
     * @return array{0: Organization, 1: User, 2: ExpenseCategory}
     */
    protected function context(): array
    {
        $organization = Organization::factory()->create();
        $user = User::factory()->create(['email_verified_at' => now()]);
        $this->createOrganizationAdmin($organization, $user);
        $category = ExpenseCategory::factory()->for($organization)->create(['name' => 'Transport']);
        Sanctum::actingAs($user);

        return [$organization, $user, $category];
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function record(Organization $organization, string $categoryId, array $overrides = [])
    {
        return $this->postJson(
            "/api/v1/organizations/{$organization->id}/expenses",
            array_merge([
                'expense_category_id' => $categoryId,
                'description' => 'Fuel for delivery bike',
                'amount' => '1500.0000',
                'payee' => 'Total Filling Station',
                'payment_method' => 'cash',
            ], $overrides)
        );
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function ledgerFor(Organization $organization, string $expenseId): array
    {
        return JournalEntry::query()
            ->where('organization_id', $organization->id)
            ->where('source_id', $expenseId)
            ->orderBy('posted_at')
            ->with('lines.account')
            ->get()
            ->flatMap(fn (JournalEntry $entry) => $entry->lines->map(fn ($line) => [
                'entry' => $entry->source_type,
                'reverses' => $entry->reverses_journal_entry_id !== null,
                'code' => $line->account->code,
                'debit' => (int) $line->debit,
                'credit' => (int) $line->credit,
            ]))
            ->all();
    }

    public function test_recording_an_expense_posts_a_balanced_journal_entry(): void
    {
        [$organization, , $category] = $this->context();

        $expenseId = $this->record($organization, $category->id)->assertCreated()->json('data.id');

        $lines = $this->ledgerFor($organization, $expenseId);

        $this->assertCount(2, $lines);
        $this->assertSame('expense', $lines[0]['entry']);
        $this->assertSame(['5100' => 15000000, '1000' => 15000000], [
            $lines[0]['code'] => $lines[0]['debit'],
            $lines[1]['code'] => $lines[1]['credit'],
        ]);
        $this->assertSame(
            array_sum(array_column($lines, 'debit')),
            array_sum(array_column($lines, 'credit'))
        );
    }

    public function test_the_payment_method_decides_the_credited_account(): void
    {
        [$organization, , $category] = $this->context();

        $expenseId = $this->record($organization, $category->id, ['payment_method' => 'bank_transfer'])
            ->assertCreated()->json('data.id');

        $lines = $this->ledgerFor($organization, $expenseId);

        $this->assertSame('5100', $lines[0]['code']);
        $this->assertSame('1010', $lines[1]['code']);
    }

    public function test_voiding_an_expense_posts_a_reversing_entry(): void
    {
        [$organization, , $category] = $this->context();
        $expenseId = $this->record($organization, $category->id)->assertCreated()->json('data.id');

        $this->postJson("/api/v1/organizations/{$organization->id}/expenses/{$expenseId}/void")->assertOk();

        $lines = $this->ledgerFor($organization, $expenseId);

        // The original entry stays, plus a mirroring reversal.
        $this->assertCount(4, $lines);
        $reversal = array_values(array_filter($lines, fn ($line) => $line['reverses']));
        $this->assertCount(2, $reversal);
        $this->assertSame(15000000, array_sum(array_column($reversal, 'debit')));
        $this->assertSame(
            array_sum(array_column($lines, 'debit')),
            array_sum(array_column($lines, 'credit'))
        );
    }

    public function test_editing_an_amount_reverses_and_reposts_the_entry(): void
    {
        [$organization, , $category] = $this->context();
        $expenseId = $this->record($organization, $category->id)->assertCreated()->json('data.id');

        $this->patchJson(
            "/api/v1/organizations/{$organization->id}/expenses/{$expenseId}",
            ['amount' => '2000.0000']
        )->assertOk();

        $lines = $this->ledgerFor($organization, $expenseId);
        $this->assertCount(6, $lines);

        $expense5100 = array_values(array_filter($lines, fn ($line) => $line['code'] === '5100'));
        $net = array_sum(array_column($expense5100, 'debit')) - array_sum(array_column($expense5100, 'credit'));
        $this->assertSame(20000000, $net);
    }

    public function test_editing_a_note_leaves_the_journal_untouched(): void
    {
        [$organization, , $category] = $this->context();
        $expenseId = $this->record($organization, $category->id)->assertCreated()->json('data.id');

        $this->patchJson(
            "/api/v1/organizations/{$organization->id}/expenses/{$expenseId}",
            ['note' => 'Receipt filed in the blue folder']
        )->assertOk();

        $this->assertCount(2, $this->ledgerFor($organization, $expenseId));
    }
}
