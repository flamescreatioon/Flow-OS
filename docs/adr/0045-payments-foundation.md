# ADR 0045: Payments Foundation

Status: ACCEPTED
Date: 2026-12-09

## Context

The domain audit lists Payments as the one remaining `PLANNED` commercial
domain (`docs/domain/current-domain-audit.md`). Two shipped features deferred
their settlement design to it:

- ADR 0040 accepts a single tender at the counter and states that "unpaid,
  partial, and split settlement require the Payments domain's allocation
  design and stay deferred — a payment is not a sale".
- ADR 0036 leaves invoice settlement out of invoicing for the same reason.

`docs/domain/payments-domain.md` fixes the vocabulary: Payments owns Payment,
PaymentAllocation, and Refund direction; a payment is settlement, not a sale or
an invoice; one document may have zero, one, or many allocations; and a refund
or reversal is a traceable correction record, never a deletion of a payment.

## Decision

**1. A payment is a settlement record, separate from the documents it
settles.** It carries direction (`in` / `out`), method, currency, amount,
counterparty, an optional reference, and a calendar day plus a UTC instant. It
has no stock effect and never rewrites the total of the document it settles.

**2. Allocations express what a payment settles.** `payment_allocations` rows
point at a settlement document through a curated type discriminator
(`sale`, `sale_return`, `invoice`) plus a uuid column rather than a generic
polymorphic pair, so the discriminator stays a closed list and the columns stay
indexable. The payment's amount is authored by the server as the sum of its
allocations; a client states allocations, never a total.

**3. The unsettled balance is derived, not stored.** For a document, settled
amount is the sum of allocations belonging to payments that are not voided, and
the unsettled balance is the document total minus that sum. No balance column
is added to sales, sale returns, or invoices: the same derivation ADR 0033 used
for stock balances, and it cannot drift.

**4. Only settleable documents can be allocated.** A sale must not be voided, a
sale return must not be voided, and an invoice must be issued. An allocation
may not exceed the document's unsettled balance. Direction is checked against
the document family: a receipt settles a sale or an invoice, a payout settles a
sale return, because applying either to the other family is a classification
error rather than a correction.

**5. Void is terminal.** Voiding a payment keeps the record and its allocation
rows as evidence and marks the payment voided; its allocations stop counting
toward every balance. Voiding an already voided payment is rejected. There is
no update or delete path.

**6. Payments are numbered `PAY-`** through the shared organization-scoped
document sequence service, alongside `GRN-`, `INV-`, `EXP-`, `SALE-`, and
`SRT-`.

**7. Recording and voiding are audited** as `payments.payment_recorded` and
`payments.payment_voided` through the shared audit logger.

## Alternatives Considered

**A balance column on the document.** Rejected: it duplicates the allocation
rows, must be kept consistent on every write path, and would have to be
corrected by hand when a payment is voided. Derived balances cannot drift.

**Storing the payment amount as client input and validating it.** Rejected: a
client stating a total and an allocation list could disagree with itself. The
server authors the amount from the allocations it validated.

**A generic `document_type` + `document_id` polymorphic pair.** Rejected:
Laravel's polymorphic relation keys off an unconstrained class name, so no
foreign key could be enforced and the list of settleable documents would not be
closed. A curated enum discriminator keeps it both closed and checked.

**A separate refunds table.** Deferred: a refund in this slice is a payout
payment settling a sale return, matching how ADR 0041 already records the
refund amount on the return. A dedicated refund record can be added when the
ledger arrives.

## Consequences

### Positive

- Sales can now be settled partially, by several payments, or not at all,
  which is what POS credit and invoice settlement were waiting on.
- Outstanding balances are exact and derived, never a cache to reconcile.
- Voiding a payment is a single status change that frees the settled balance
  immediately.

### Negative / Trade-offs

- Summing allocations on read is one extra query per balance; aggregation stays
  cheap at current volumes and can be indexed further if it becomes a hot path.
- The allocation discriminator duplicates knowledge of which models are
  settleable; adding one means updating the enum and the service's resolve
  match.
- A voided payment's allocations remain in the table and every balance query
  must join the payment to exclude them. That is one join, and it is in one
  place: `PaymentService::settledAmount`.

## Security / Tenancy Impact

Payments and their allocations carry `organization_id` and every query scopes
by organization. The path organization is the scope and `payment.view`,
`payment.create`, and `payment.void` are the authority; a document from another
organization is rejected as if it did not exist. A payment row cannot be
written across tenants because allocation resolution finds documents only
inside the caller's organization.

## Offline / Data Impact

Payments are observed by `RecordsSyncChanges` under a new `payment` resource
family, so a reconnecting client learns a payment changed and re-reads it. This
is the first resource family added after ADR 0044 was accepted, exercising the
curated-list rule.
