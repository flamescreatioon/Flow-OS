<?php

namespace App\Application\Payments;

use App\Application\Accounting\LedgerService;
use App\Application\Audit\AuditLogger;
use App\Application\Documents\DocumentNumberService;
use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Enums\PaymentDirection;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Enums\SettlementTarget;
use App\Models\GoodsReceipt;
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
 * The payment settlement lifecycle (ADR 0045, extended by ADR 0046).
 *
 * A payment is recorded on creation, in one transaction with its allocation
 * rows and the journal entry that keeps the ledger balanced. The amount is
 * authored by the server from the allocations: a client states what each
 * document is settled by, never a total. A receipt (`in`) settles a finalized
 * sale or an issued invoice; a payout (`out`) settles a recorded sale return
 * or a recorded goods receipt, never one that is voided. It carries no stock
 * effect and does not rewrite the document's own totals: the outstanding
 * balance is derived by subtracting the live allocations from the document
 * total.
 *
 * Void is terminal. The payment and its allocations are kept as evidence; a
 * voided payment stops counting toward every balance it touched, and the
 * ledger gets a reversing entry rather than an edit.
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

            $allocations = $this->prepareAllocations(
                $organization,
                $direction,
                $data['allocations'],
                $data['supplier_id'] ?? null
            );

            $total = array_sum(array_column($allocations, 'amount'));

            if ($total <= 0) {
                throw new LogicException('A payment must settle a positive amount.');
            }

            $number = app(DocumentNumberService::class)->allocateNext($organization, DocumentNumberService::PAYMENT);

            $paidAt = now();
            $customerId = $data['customer_id'] ?? null;
            $supplierId = $data['supplier_id'] ?? null;

            // A walk-in receipt or a supplier payout commonly names no
            // counterparty; derive it from the settled document when the
            // client left it out.
            if ($customerId === null && $direction === PaymentDirection::In) {
                $customerId = $this->deriveCustomerId($allocations);
            }

            if ($supplierId === null && $direction === PaymentDirection::Out) {
                $supplierId = $this->deriveSupplierId($allocations);
            }

            $payment = Payment::create([
                'organization_id' => $organization->id,
                'direction' => $direction->value,
                'payment_number' => $number,
                'document_number' => app(DocumentNumberService::class)->render(DocumentNumberService::PAYMENT, $number),
                'status' => PaymentStatus::Recorded->value,
                'method' => $method->value,
                'currency' => $organization->currency ?? 'NGN',
                'amount' => $total,
                'customer_id' => $customerId,
                'supplier_id' => $supplierId,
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

            // The accounting entry is written in the same transaction: a
            // payment that cannot be posted is not recorded at all.
            app(LedgerService::class)->postPayment($organization, $payment, $allocations, $actor);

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
     * kept as evidence, the payment stops settling what it settled, and the
     * ledger receives a reversing entry referencing the original.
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

            app(LedgerService::class)->reversePayment($organization, $payment, $actor);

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

    private function deriveCustomerId(array $allocations): ?string
    {
        foreach ($allocations as $allocation) {
            if ($allocation['type'] === SettlementTarget::Sale) {
                $customerId = Sale::query()->whereKey($allocation['id'])->value('customer_id');
                if ($customerId !== null) {
                    return $customerId;
                }
            }

            if ($allocation['type'] === SettlementTarget::Invoice) {
                $customerId = Invoice::query()->whereKey($allocation['id'])->value('customer_id');
                if ($customerId !== null) {
                    return $customerId;
                }
            }
        }

        return null;
    }

    private function deriveSupplierId(array $allocations): ?string
    {
        foreach ($allocations as $allocation) {
            if ($allocation['type'] === SettlementTarget::GoodsReceipt) {
                $supplierId = GoodsReceipt::query()->whereKey($allocation['id'])->value('supplier_id');
                if ($supplierId !== null) {
                    return $supplierId;
                }
            }
        }

        return null;
    }

    /**
     * Validate every allocation before anything is written: a bad allocation
     * costs one query, not a rollback of half a payment. Repeated allocations
     * to the same document accumulate against that document's balance.
     *
     * @return array<int, array{type: SettlementTarget, id: string, amount: int}>
     */
    private function prepareAllocations(
        Organization $organization,
        PaymentDirection $direction,
        array $input,
        ?string $supplierId = null
    ): array {
        if ($input === []) {
            throw new LogicException('A payment needs at least one allocation.');
        }

        $prepared = [];
        $pending = [];

        foreach ($input as $row) {
            $type = SettlementTarget::from($row['type']);
            $amount = UnitPrice::parse($row['amount'])->scaledValue();

            if ($amount <= 0) {
                throw new LogicException('An allocation must be a positive amount.');
            }

            $document = $this->resolveDocument($organization, $type, $row['id'], $direction, $supplierId);

            $key = $type->value.':'.$document->id;
            $settled = $this->settledAmount($type, $document->id) + ($pending[$key] ?? 0);

            if ($settled + $amount > $this->documentTotal($document, $type)) {
                throw new LogicException('The allocation exceeds the unsettled balance of the document.');
            }

            $pending[$key] = ($pending[$key] ?? 0) + $amount;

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
        PaymentDirection $direction,
        ?string $supplierId = null
    ): Invoice|Sale|SaleReturn|GoodsReceipt {
        $document = match ($type) {
            SettlementTarget::Sale => Sale::query()->where('organization_id', $organization->id)->find($id),
            SettlementTarget::SaleReturn => SaleReturn::query()->where('organization_id', $organization->id)->find($id),
            SettlementTarget::Invoice => Invoice::query()->where('organization_id', $organization->id)->find($id),
            SettlementTarget::GoodsReceipt => GoodsReceipt::query()->where('organization_id', $organization->id)->find($id),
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

        if ($type === SettlementTarget::GoodsReceipt && $document->status->value !== 'recorded') {
            throw new LogicException('Only a recorded goods receipt can be settled.');
        }

        if (
            $type === SettlementTarget::GoodsReceipt
            && $supplierId !== null
            && $document->supplier_id !== null
            && $document->supplier_id !== $supplierId
        ) {
            throw new LogicException('The goods receipt belongs to a different supplier.');
        }

        // Money received settles a sale or an invoice; a payout pays a
        // supplier for goods received or refunds a sale return. Applying a
        // direction to the other family is a classification error, not a
        // correction.
        if ($direction === PaymentDirection::In && in_array($type, [SettlementTarget::SaleReturn, SettlementTarget::GoodsReceipt], true)) {
            throw new LogicException('A receipt settles a sale or an invoice.');
        }

        if ($direction === PaymentDirection::Out && ! in_array($type, [SettlementTarget::SaleReturn, SettlementTarget::GoodsReceipt], true)) {
            throw new LogicException('A payout settles a sale return or a goods receipt.');
        }

        return $document;
    }

    public function documentTotal(Invoice|Sale|SaleReturn|GoodsReceipt $document, SettlementTarget $type): int
    {
        return match ($type) {
            SettlementTarget::Sale => (int) $document->grand_total,
            SettlementTarget::SaleReturn => (int) $document->refund_total,
            SettlementTarget::Invoice => (int) $document->grand_total,
            SettlementTarget::GoodsReceipt => (int) $document->total_cost,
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

    /**
     * Documents a new payment can still settle, with their derived balances.
     * The web payment form uses this to pick allocations instead of pasting
     * document ids.
     *
     * @return array<int, array<string, mixed>>
     */
    public function settleable(Organization $organization, ?PaymentDirection $direction = null, int $limit = 100): array
    {
        $types = match ($direction) {
            PaymentDirection::In => [SettlementTarget::Sale, SettlementTarget::Invoice],
            PaymentDirection::Out => [SettlementTarget::SaleReturn, SettlementTarget::GoodsReceipt],
            null => SettlementTarget::cases(),
        };

        $settled = [];
        PaymentAllocation::query()
            ->join('payments', 'payments.id', '=', 'payment_allocations.payment_id')
            ->where('payment_allocations.organization_id', $organization->id)
            ->where('payments.status', PaymentStatus::Recorded->value)
            ->selectRaw('payment_allocations.allocatable_type, payment_allocations.allocatable_id, SUM(payment_allocations.amount) as settled')
            ->groupBy('payment_allocations.allocatable_type', 'payment_allocations.allocatable_id')
            ->get()
            ->each(function ($row) use (&$settled) {
                $settled[$row->allocatable_type->value.':'.$row->allocatable_id] = (int) $row->settled;
            });

        $rows = [];

        foreach ($types as $type) {
            $documents = match ($type) {
                SettlementTarget::Sale => Sale::query()
                    ->where('organization_id', $organization->id)
                    ->where('status', 'finalized')
                    ->orderByDesc('created_at')->limit($limit)->get(),
                SettlementTarget::Invoice => Invoice::query()
                    ->where('organization_id', $organization->id)
                    ->where('status', 'issued')
                    ->orderByDesc('created_at')->limit($limit)->get(),
                SettlementTarget::SaleReturn => SaleReturn::query()
                    ->with('sale')
                    ->where('organization_id', $organization->id)
                    ->where('status', 'recorded')
                    ->orderByDesc('created_at')->limit($limit)->get(),
                SettlementTarget::GoodsReceipt => GoodsReceipt::query()
                    ->where('organization_id', $organization->id)
                    ->where('status', 'recorded')
                    ->orderByDesc('created_at')->limit($limit)->get(),
            };

            foreach ($documents as $document) {
                $total = $this->documentTotal($document, $type);
                $already = $settled[$type->value.':'.$document->id] ?? 0;
                $outstanding = $total - $already;

                if ($outstanding <= 0) {
                    continue;
                }

                $rows[] = [
                    'id' => $document->id,
                    'type' => $type->value,
                    'document_number' => $document->document_number,
                    'counterparty_name' => match ($type) {
                        SettlementTarget::Sale, SettlementTarget::Invoice => $document->customer_name,
                        SettlementTarget::SaleReturn => $document->sale?->customer_name,
                        SettlementTarget::GoodsReceipt => $document->supplier_name,
                    },
                    'total' => UnitPrice::of($total)->toString(),
                    'settled' => UnitPrice::of($already)->toString(),
                    'outstanding' => UnitPrice::of($outstanding)->toString(),
                    'currency' => $organization->currency ?? 'NGN',
                    'occurred_on' => match ($type) {
                        SettlementTarget::Sale => $document->sold_on?->format('Y-m-d'),
                        SettlementTarget::Invoice => $document->issued_at?->format('Y-m-d'),
                        SettlementTarget::SaleReturn => $document->returned_on?->format('Y-m-d'),
                        SettlementTarget::GoodsReceipt => $document->received_on?->format('Y-m-d'),
                    },
                ];
            }
        }

        return $rows;
    }
}
