<?php

namespace App\Application\Payments;

use App\Application\Audit\AuditLogger;
use App\Application\Documents\DocumentNumberService;
use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Enums\PaymentDirection;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Enums\SettlementTarget;
use App\Models\Invoice;
use App\Models\Organization;
use App\Models\Payment;
use App\Models\PaymentAllocation;
use App\Models\Sale;
use App\Models\SaleReturn;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use LogicException;

/**
 * The payment settlement lifecycle (ADR 0045).
 *
 * A payment is recorded on creation, in one transaction with its allocation
 * rows. The amount is authored by the server from the allocations: a client
 * states what each document is settled by, never a total. A payment settles
 * settlement documents only -- finalized sales, recorded sale returns, and
 * issued invoices -- and never one that is voided. It carries no stock effect
 * and does not rewrite the document's own totals: the outstanding balance is
 * derived by subtracting the live allocations from the document total.
 *
 * Void is terminal. The payment and its allocations are kept as evidence; a
 * voided payment stops counting toward every balance it touched.
 */
final class PaymentService
{
    public function create(Organization $organization, array $data, User $actor): Payment
    {
        return DB::transaction(function () use ($organization, $data, $actor) {
            $direction = PaymentDirection::from($data['direction'] ?? PaymentDirection::In->value);
            $method = isset($data['method'])
                ? PaymentMethod::from($data['method'])
                : PaymentMethod::Cash;

            $allocations = $this->prepareAllocations($organization, $direction, $data['allocations']);

            $total = array_sum(array_column($allocations, 'amount'));

            if ($total <= 0) {
                throw new LogicException('A payment must settle a positive amount.');
            }

            $number = app(DocumentNumberService::class)->allocateNext($organization, DocumentNumberService::PAYMENT);

            $paidAt = now();

            $payment = Payment::create([
                'organization_id' => $organization->id,
                'direction' => $direction->value,
                'payment_number' => $number,
                'document_number' => app(DocumentNumberService::class)->render(DocumentNumberService::PAYMENT, $number),
                'status' => PaymentStatus::Recorded->value,
                'method' => $method->value,
                'currency' => $organization->currency ?? 'NGN',
                'amount' => $total,
                'customer_id' => $data['customer_id'] ?? null,
                'supplier_id' => $data['supplier_id'] ?? null,
                'reference' => $data['reference'] ?? null,
                'paid_on' => $data['paid_on'] ?? $paidAt->toDateString(),
                'paid_at' => $paidAt,
                'note' => $data['note'] ?? null,
            ]);

            foreach ($allocations as $allocation) {
                PaymentAllocation::create([
                    'organization_id' => $organization->id,
                    'payment_id' => $payment->id,
                    'allocatable_type' => $allocation['type']->value,
                    'allocatable_id' => $allocation['id'],
                    'amount' => $allocation['amount'],
                ]);
            }

            app(AuditLogger::class)->record(
                $organization,
                $actor,
                'payments.payment_recorded',
                'payment',
                $payment->id,
                [
                    'organization_id' => $organization->id,
                    'document_number' => $payment->document_number,
                    'direction' => $direction->value,
                    'method' => $method->value,
                    'amount' => UnitPrice::of($total)->toString(),
                    'allocation_count' => count($allocations),
                ]
            );

            return $payment->load(['allocations', 'customer', 'supplier']);
        });
    }

    /**
     * Void a recorded payment. Terminal: the record and its allocations are
     * kept as evidence, and the payment stops settling what it settled.
     */
    public function void(Organization $organization, Payment $payment, User $actor): Payment
    {
        return DB::transaction(function () use ($organization, $payment, $actor) {
            $payment = Payment::query()
                ->where('organization_id', $organization->id)
                ->lockForUpdate()
                ->find($payment->id);

            if (! $payment) {
                throw new LogicException('The payment does not belong to this organization.');
            }

            if ($payment->isVoided()) {
                throw new LogicException('The payment is already voided.');
            }

            $payment->forceFill([
                'status' => PaymentStatus::Voided->value,
                'voided_at' => now(),
            ])->save();

            app(AuditLogger::class)->record(
                $organization,
                $actor,
                'payments.payment_voided',
                'payment',
                $payment->id,
                [
                    'organization_id' => $organization->id,
                    'document_number' => $payment->document_number,
                    'amount' => UnitPrice::of($payment->amount)->toString(),
                ]
            );

            return $payment->load(['allocations', 'customer', 'supplier']);
        });
    }

    /**
     * Validate every allocation before anything is written: a bad allocation
     * costs one query, not a rollback of half a payment.
     *
     * @return array<int, array{type: SettlementTarget, id: string, amount: int}>
     */
    private function prepareAllocations(Organization $organization, PaymentDirection $direction, array $input): array
    {
        if ($input === []) {
            throw new LogicException('A payment needs at least one allocation.');
        }

        $prepared = [];

        foreach ($input as $row) {
            $type = SettlementTarget::from($row['type']);
            $amount = UnitPrice::parse($row['amount'])->scaledValue();

            if ($amount <= 0) {
                throw new LogicException('An allocation must be a positive amount.');
            }

            $document = $this->resolveDocument($organization, $type, $row['id'], $direction);

            $settled = $this->settledAmount($type, $document->id);

            if ($settled + $amount > $this->documentTotal($document, $type)) {
                throw new LogicException('The allocation exceeds the unsettled balance of the document.');
            }

            $prepared[] = [
                'type' => $type,
                'id' => $document->id,
                'amount' => $amount,
            ];
        }

        return $prepared;
    }

    /**
     * Resolve a settlement document. It must belong to the organization, be in
     * a settleable state for the direction, and never be voided.
     */
    private function resolveDocument(
        Organization $organization,
        SettlementTarget $type,
        string $id,
        PaymentDirection $direction
    ): Invoice|Sale|SaleReturn {
        $document = match ($type) {
            SettlementTarget::Sale => Sale::query()->where('organization_id', $organization->id)->find($id),
            SettlementTarget::SaleReturn => SaleReturn::query()->where('organization_id', $organization->id)->find($id),
            SettlementTarget::Invoice => Invoice::query()->where('organization_id', $organization->id)->find($id),
        };

        if (! $document) {
            throw new LogicException('The document does not belong to this organization.');
        }

        if ($type === SettlementTarget::Sale && $document->status->value === 'voided') {
            throw new LogicException('A voided sale cannot be settled.');
        }

        if ($type === SettlementTarget::SaleReturn && $document->status === 'voided') {
            throw new LogicException('A voided sale return cannot be settled.');
        }

        if ($type === SettlementTarget::Invoice && $document->status->value !== 'issued') {
            throw new LogicException('Only an issued invoice can be settled.');
        }

        // Money received settles a sale or an invoice; a refund we owe settles
        // a sale return. Applying either direction to the other family is a
        // classification error, not a correction.
        if ($direction === PaymentDirection::In && $type === SettlementTarget::SaleReturn) {
            throw new LogicException('A receipt cannot settle a sale return.');
        }

        if ($direction === PaymentDirection::Out && $type !== SettlementTarget::SaleReturn) {
            throw new LogicException('A payout settles a sale return.');
        }

        return $document;
    }

    public function documentTotal(Invoice|Sale|SaleReturn $document, SettlementTarget $type): int
    {
        return match ($type) {
            SettlementTarget::Sale => (int) $document->grand_total,
            SettlementTarget::SaleReturn => (int) $document->refund_total,
            SettlementTarget::Invoice => (int) $document->grand_total,
        };
    }

    /**
     * What live payments have already settled against a document. Allocations
     * of a voided payment do not count.
     */
    public function settledAmount(SettlementTarget $type, string $documentId): int
    {
        return (int) PaymentAllocation::query()
            ->join('payments', 'payments.id', '=', 'payment_allocations.payment_id')
            ->where('payment_allocations.allocatable_type', $type->value)
            ->where('payment_allocations.allocatable_id', $documentId)
            ->where('payments.status', PaymentStatus::Recorded->value)
            ->sum('payment_allocations.amount');
    }
}
