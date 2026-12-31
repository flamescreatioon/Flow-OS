<?php

namespace App\Application\Accounting;

use App\Application\Audit\AuditLogger;
use App\Application\Documents\DocumentNumberService;
use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Enums\LedgerAccountType;
use App\Enums\PaymentDirection;
use App\Enums\PaymentMethod;
use App\Enums\SettlementTarget;
use App\Models\Expense;
use App\Models\JournalEntry;
use App\Models\JournalLine;
use App\Models\LedgerAccount;
use App\Models\Organization;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use LogicException;

/**
 * The double-entry ledger (ADR 0046).
 *
 * Accounts are seeded per organization with a fixed system chart: payment
 * method accounts and the settlement accounts payments post against. Every
 * entry is validated to balance before it is written; posted entries are
 * immutable and a reversal is a new entry that references the original.
 * Payment posting rules:
 *   receipt (in):  Dr method account    Cr sales revenue (sale) / accounts receivable (invoice)
 *   payout (out):  Dr sales returns (sale return) / purchases (goods receipt)  Cr method account
 */
final class LedgerService
{
    public const SOURCE_PAYMENT = 'payment';

    public const SOURCE_PAYMENT_REVERSAL = 'payment_reversal';

    public const SOURCE_EXPENSE = 'expense';

    public const SOURCE_EXPENSE_REVERSAL = 'expense_reversal';

    /** @var array<string, array{0: string, 1: LedgerAccountType}> */
    private const CHART = [
        '1000' => ['Cash on hand', LedgerAccountType::Asset],
        '1010' => ['Bank', LedgerAccountType::Asset],
        '1020' => ['Card clearing', LedgerAccountType::Asset],
        '1090' => ['Other payment channels', LedgerAccountType::Asset],
        '1100' => ['Accounts receivable', LedgerAccountType::Asset],
        '2000' => ['Accounts payable', LedgerAccountType::Liability],
        '4000' => ['Sales revenue', LedgerAccountType::Income],
        '4100' => ['Sales returns', LedgerAccountType::Income],
        '5000' => ['Purchases', LedgerAccountType::Expense],
        '5100' => ['Operating expenses', LedgerAccountType::Expense],
    ];

    /**
     * @return array<string, LedgerAccount>
     */
    public function accounts(Organization $organization): array
    {
        $accounts = [];

        foreach (self::CHART as $code => [$name, $type]) {
            $accounts[$code] = LedgerAccount::firstOrCreate(
                ['organization_id' => $organization->id, 'code' => $code],
                ['name' => $name, 'type' => $type->value]
            );
        }

        return $accounts;
    }

    public function methodAccountCode(PaymentMethod $method): string
    {
        return match ($method) {
            PaymentMethod::Cash => '1000',
            PaymentMethod::BankTransfer => '1010',
            PaymentMethod::Card => '1020',
            PaymentMethod::Other => '1090',
        };
    }

    /**
     * Post the journal entry for a recorded payment.
     *
     * @param  array<int, array{type: SettlementTarget, id: string, amount: int}>  $allocations
     */
    public function postPayment(Organization $organization, Payment $payment, array $allocations, User $actor): JournalEntry
    {
        $lines = [];
        $total = 0;

        foreach ($allocations as $allocation) {
            $type = $allocation['type'];
            $amount = (int) $allocation['amount'];
            $total += $amount;

            if ($payment->direction === PaymentDirection::In) {
                $code = $type === SettlementTarget::Invoice ? '1100' : '4000';
                $this->addLine($lines, $code, 'credit', $amount);
            } else {
                $code = $type === SettlementTarget::GoodsReceipt ? '5000' : '4100';
                $this->addLine($lines, $code, 'debit', $amount);
            }
        }

        $methodCode = $this->methodAccountCode($payment->method);

        if ($payment->direction === PaymentDirection::In) {
            $this->addLine($lines, $methodCode, 'debit', $total);
        } else {
            $this->addLine($lines, $methodCode, 'credit', $total);
        }

        return $this->postEntry($organization, array_values($lines), [
            'source_type' => self::SOURCE_PAYMENT,
            'source_id' => $payment->id,
            'reverses_journal_entry_id' => null,
            'memo' => 'Payment '.$payment->document_number,
        ], $actor);
    }

    /**
     * Post a reversing entry for a voided payment. Returns null when the
     * payment has no posted entry (for example, a payment recorded before the
     * ledger existed).
     */
    public function reversePayment(Organization $organization, Payment $payment, User $actor): ?JournalEntry
    {
        return $this->reverseSource(
            $organization,
            self::SOURCE_PAYMENT,
            $payment->id,
            self::SOURCE_PAYMENT_REVERSAL,
            $payment->document_number,
            $actor
        );
    }

    /**
     * Post the journal entry for a recorded expense: operating expenses are
     * debited, the payment method account is credited.
     */
    public function postExpense(Organization $organization, Expense $expense, User $actor): JournalEntry
    {
        $amount = (int) $expense->amount;
        $lines = [];

        $this->addLine($lines, '5100', 'debit', $amount);
        $this->addLine($lines, $this->methodAccountCode($expense->payment_method), 'credit', $amount);

        return $this->postEntry($organization, array_values($lines), [
            'source_type' => self::SOURCE_EXPENSE,
            'source_id' => $expense->id,
            'memo' => 'Expense '.$expense->document_number,
        ], $actor);
    }

    public function reverseExpense(Organization $organization, Expense $expense, User $actor): ?JournalEntry
    {
        return $this->reverseSource(
            $organization,
            self::SOURCE_EXPENSE,
            $expense->id,
            self::SOURCE_EXPENSE_REVERSAL,
            $expense->document_number,
            $actor
        );
    }

    /**
     * Post a reversing entry that mirrors the latest live entry for a source
     * and references it. The original stays untouched; both are kept.
     */
    private function reverseSource(
        Organization $organization,
        string $sourceType,
        string $sourceId,
        string $reversalSourceType,
        ?string $sourceDocumentNumber,
        User $actor
    ): ?JournalEntry {
        $original = JournalEntry::query()
            ->where('organization_id', $organization->id)
            ->where('source_type', $sourceType)
            ->where('source_id', $sourceId)
            ->whereNull('reverses_journal_entry_id')
            ->latest('posted_at')
            ->first();

        if (! $original) {
            return null;
        }

        $lines = $original->lines()->with('account')->get()->map(fn (JournalLine $line) => [
            'account_code' => $line->account->code,
            'debit' => $line->credit,
            'credit' => $line->debit,
        ])->all();

        $memo = 'Reversal of '.$original->document_number
            .($sourceDocumentNumber ? ' ('.$sourceDocumentNumber.')' : '');

        return $this->postEntry($organization, $lines, [
            'source_type' => $reversalSourceType,
            'source_id' => $sourceId,
            'reverses_journal_entry_id' => $original->id,
            'memo' => $memo,
        ], $actor);
    }

    /**
     * Derived account balances: the normal side of the account class minus
     * its opposite side.
     *
     * @return array<int, array<string, mixed>>
     */
    public function accountBalances(Organization $organization): array
    {
        $accounts = $this->accounts($organization);

        $totals = JournalLine::query()
            ->where('organization_id', $organization->id)
            ->selectRaw('ledger_account_id, SUM(debit) as debit_total, SUM(credit) as credit_total')
            ->groupBy('ledger_account_id')
            ->get()
            ->keyBy('ledger_account_id');

        $rows = [];

        foreach ($accounts as $account) {
            $row = $totals->get($account->id);
            $debit = (int) ($row->debit_total ?? 0);
            $credit = (int) ($row->credit_total ?? 0);
            $balance = in_array($account->type, [LedgerAccountType::Asset, LedgerAccountType::Expense], true)
                ? $debit - $credit
                : $credit - $debit;

            $rows[] = [
                'id' => $account->id,
                'code' => $account->code,
                'name' => $account->name,
                'type' => $account->type->value,
                'debit_total' => UnitPrice::of($debit)->toString(),
                'credit_total' => UnitPrice::of($credit)->toString(),
                'balance' => UnitPrice::of($balance)->toString(),
            ];
        }

        return $rows;
    }

    /**
     * @param  array<string, array{account_code: string, debit: int, credit: int}>  $lines
     */
    private function addLine(array &$lines, string $code, string $side, int $amount): void
    {
        if ($amount <= 0) {
            return;
        }

        $lines[$code] ??= ['account_code' => $code, 'debit' => 0, 'credit' => 0];
        $lines[$code][$side] += $amount;
    }

    /**
     * @param  array<int, array{account_code: string, debit: int, credit: int}>  $lines
     * @param  array<string, mixed>  $meta
     */
    private function postEntry(Organization $organization, array $lines, array $meta, User $actor): JournalEntry
    {
        $debits = array_sum(array_column($lines, 'debit'));
        $credits = array_sum(array_column($lines, 'credit'));

        if ($debits <= 0 || $debits !== $credits) {
            throw new LogicException('The journal entry does not balance.');
        }

        $accounts = $this->accounts($organization);

        return DB::transaction(function () use ($organization, $lines, $meta, $actor, $accounts, $debits) {
            $number = app(DocumentNumberService::class)->allocateNext($organization, DocumentNumberService::JOURNAL);

            $entry = JournalEntry::create([
                'organization_id' => $organization->id,
                'entry_number' => $number,
                'document_number' => app(DocumentNumberService::class)->render(DocumentNumberService::JOURNAL, $number),
                'source_type' => $meta['source_type'],
                'source_id' => $meta['source_id'],
                'reverses_journal_entry_id' => $meta['reverses_journal_entry_id'] ?? null,
                'memo' => $meta['memo'] ?? null,
                'posted_at' => now(),
                'posted_by' => $actor->id,
            ]);

            foreach ($lines as $line) {
                JournalLine::create([
                    'organization_id' => $organization->id,
                    'journal_entry_id' => $entry->id,
                    'ledger_account_id' => $accounts[$line['account_code']]->id,
                    'debit' => (int) $line['debit'],
                    'credit' => (int) $line['credit'],
                ]);
            }

            app(AuditLogger::class)->record(
                $organization,
                $actor,
                'accounting.journal_posted',
                'journal_entry',
                $entry->id,
                [
                    'organization_id' => $organization->id,
                    'document_number' => $entry->document_number,
                    'source_type' => $entry->source_type,
                    'source_id' => $entry->source_id,
                    'amount' => UnitPrice::of($debits)->toString(),
                ]
            );

            return $entry->load(['lines.account']);
        });
    }
}
