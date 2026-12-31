<?php

namespace App\Application\Finance;

use App\Application\Audit\AuditLogger;
use App\Application\Documents\DocumentNumberService;
use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Enums\CashSessionStatus;
use App\Enums\ExpenseStatus;
use App\Enums\PaymentDirection;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Enums\SaleStatus;
use App\Models\Branch;
use App\Models\CashSession;
use App\Models\Expense;
use App\Models\Organization;
use App\Models\Payment;
use App\Models\Sale;
use App\Models\SaleReturn;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;
use LogicException;

/**
 * Cash/till sessions (ADR 0046).
 *
 * A session opens with a counted float and closes once with the counted
 * cash. Expected cash is derived inside the session window from the cash
 * movements recorded there: cash sales, cash refunds, recorded cash payments
 * in and out, and recorded cash expenses paid out of the till. Non-cash
 * methods never touch it. Closing snapshots
 * expected, counted, and the variance (counted minus expected).
 */
final class CashSessionService
{
    public function open(Organization $organization, array $data, User $actor): CashSession
    {
        return DB::transaction(function () use ($organization, $data, $actor) {
            $alreadyOpen = CashSession::query()
                ->where('organization_id', $organization->id)
                ->where('status', CashSessionStatus::Open->value)
                ->exists();

            if ($alreadyOpen) {
                throw new LogicException('A cash session is already open for this organization.');
            }

            $branch = null;

            if (! empty($data['branch_id'])) {
                $branch = Branch::query()
                    ->where('organization_id', $organization->id)
                    ->find($data['branch_id']);

                if (! $branch) {
                    throw new LogicException('The branch does not belong to this organization.');
                }
            }

            $float = UnitPrice::parse($data['opening_float'])->scaledValue();

            if ($float < 0) {
                throw new LogicException('The opening float cannot be negative.');
            }

            $number = app(DocumentNumberService::class)->allocateNext(
                $organization,
                DocumentNumberService::CASH_SESSION
            );

            $session = CashSession::create([
                'organization_id' => $organization->id,
                'branch_id' => $branch?->id,
                'session_number' => $number,
                'document_number' => app(DocumentNumberService::class)->render(
                    DocumentNumberService::CASH_SESSION,
                    $number
                ),
                'status' => CashSessionStatus::Open->value,
                'opening_float' => $float,
                'opened_by' => $actor->id,
                'opened_at' => now(),
                'note' => $data['note'] ?? null,
            ]);

            app(AuditLogger::class)->record(
                $organization,
                $actor,
                'finance.cash_session_opened',
                'cash_session',
                $session->id,
                [
                    'organization_id' => $organization->id,
                    'document_number' => $session->document_number,
                    'opening_float' => UnitPrice::of($float)->toString(),
                ]
            );

            return $session;
        });
    }

    /**
     * Expected cash in the till for the session window. Closed sessions read
     * their snapshot; open sessions derive the figure up to now.
     */
    public function expectedCash(CashSession $session, ?CarbonInterface $until = null): int
    {
        if (! $session->isOpen() && $session->expected_cash !== null) {
            return (int) $session->expected_cash;
        }

        $start = $session->opened_at;
        $end = $until ?? $session->closed_at ?? now();

        $cashPayments = Payment::query()
            ->where('organization_id', $session->organization_id)
            ->where('method', PaymentMethod::Cash->value)
            ->where('status', PaymentStatus::Recorded->value)
            ->whereBetween('paid_at', [$start, $end]);

        $paymentsIn = (int) (clone $cashPayments)->where('direction', PaymentDirection::In->value)->sum('amount');
        $paymentsOut = (int) (clone $cashPayments)->where('direction', PaymentDirection::Out->value)->sum('amount');

        // A counter sale hands over the grand total in cash; the change due
        // was paid back out of the drawer, so it is not till cash.
        $cashSales = (int) Sale::query()
            ->where('organization_id', $session->organization_id)
            ->where('payment_method', PaymentMethod::Cash->value)
            ->where('status', SaleStatus::Finalized->value)
            ->whereBetween('sold_at', [$start, $end])
            ->sum('grand_total');

        $cashRefunds = (int) SaleReturn::query()
            ->where('organization_id', $session->organization_id)
            ->where('refund_method', PaymentMethod::Cash->value)
            ->where('status', 'recorded')
            ->whereBetween('returned_at', [$start, $end])
            ->sum('refund_total');

        // A cash expense leaves the drawer on its spent_on calendar date.
        // spent_on carries a date cast, so it is stored with a midnight time
        // part and the window is compared date-to-date, not as a string range.
        $cashExpenses = (int) Expense::query()
            ->where('organization_id', $session->organization_id)
            ->where('payment_method', PaymentMethod::Cash->value)
            ->where('status', ExpenseStatus::Recorded->value)
            ->whereDate('spent_on', '>=', $start->toDateString())
            ->whereDate('spent_on', '<=', $end->toDateString())
            ->sum('amount');

        return (int) $session->opening_float + $paymentsIn - $paymentsOut + $cashSales - $cashRefunds - $cashExpenses;
    }

    public function close(Organization $organization, CashSession $session, array $data, User $actor): CashSession
    {
        return DB::transaction(function () use ($organization, $session, $data, $actor) {
            $session = CashSession::query()
                ->where('organization_id', $organization->id)
                ->lockForUpdate()
                ->find($session->id);

            if (! $session) {
                throw new LogicException('The cash session does not belong to this organization.');
            }

            if (! $session->isOpen()) {
                throw new LogicException('The cash session is already closed.');
            }

            $counted = UnitPrice::parse($data['counted_cash'])->scaledValue();

            if ($counted < 0) {
                throw new LogicException('The counted cash cannot be negative.');
            }

            $closedAt = now();
            $expected = $this->expectedCash($session, $closedAt);

            $session->forceFill([
                'status' => CashSessionStatus::Closed->value,
                'closed_at' => $closedAt,
                'closed_by' => $actor->id,
                'expected_cash' => $expected,
                'counted_cash' => $counted,
                'variance' => $counted - $expected,
                'note' => $data['note'] ?? $session->note,
            ])->save();

            app(AuditLogger::class)->record(
                $organization,
                $actor,
                'finance.cash_session_closed',
                'cash_session',
                $session->id,
                [
                    'organization_id' => $organization->id,
                    'document_number' => $session->document_number,
                    'expected_cash' => UnitPrice::of($expected)->toString(),
                    'counted_cash' => UnitPrice::of($counted)->toString(),
                    'variance' => UnitPrice::of($session->variance)->toString(),
                ]
            );

            return $session;
        });
    }
}
