# ADR 0040: Sales/POS Foundation

Status: ACCEPTED
Date: 2026-11-08

## Context

`docs/domain/sales-domain.md` (PLANNED) assigns Sales ownership of "Sale, SaleLine, Discount, tax snapshots, and SalesReturn" and states that "POS is a sales workflow/channel, not a separate accounting bounded context", with finalization requesting Inventory and Payments effects and future cash sessions/tills sitting at the Sales–Finance boundary. The domain relationships matrix requires finalized sales to be voided/returned/refunded, never deleted, and gives POS sales a branch contextual/required scope. The current-domain audit places "sales and POS workflows, payment foundations" as the next delivery step.

No sale code exists. The inventory movement engine (ADR 0033) is live with a pre-wired `sale` movement category, and the declared exact calculation (ADR 0036), document numbering (ADR 0035), and void-with-evidence pattern (ADRs 0036/0039) are established. The Payments domain (allocation, refunds, credit) remains PLANNED.

This decision defines the first sales slice: a finalized-on-creation POS sale with stock effects, single-tender settlement, and a touch-optimized web terminal.

## Decision

**A Sale is a finalized-on-creation commercial document.** Creating a sale completes it: the sale, its snapshot lines, and one `sale`-category stock movement per stocked line are written in a single transaction, exactly like a goods receipt (ADR 0035). The lifecycle is `finalized → voided`; void is terminal, the record is retained as evidence, excluded from every aggregate, and there is no update or delete path. Sales get an organization-scoped sequential `SALE-000001` number from the shared `document_sequences` allocator, assigned at finalization.

**The server authors the money.** The client states only product, quantity, and an optional per-line discount; the unit price of every line is resolved from the catalogue list price at sale time, so a terminal cannot reprice items. Tax settings are snapshotted from the organization at sale time (the ADR 0036 mechanism), and the declared calculation is the shared ADR 0036 math — quantity × price → gross → discount → tax → line total, scaled integers, half-up rounding once at the currency scale — delegated through `SaleTotalsCalculator` so the two documents cannot drift. Document totals are sums of rounded line values; client totals are never accepted.

**Single tender, settled at the counter.** A sale records one payment method (`cash | bank_transfer | card | other`, the existing operational enum) and the amount tendered. The tender must cover the grand total; the difference is `change_due` (meaningful for cash). Unpaid, partial, and split settlement require the Payments domain's allocation design and stay deferred — a payment is not a sale.

**Stock moves through the engine.** Sale completion calls `StockMovementService::record` per stocked line (the pre-wired `sale` category: client states a magnitude, the engine applies the negative direction) with the sale id as the movement `reference` and the sale's chosen inventory location. Non-stocked products and services sell without movements. Voiding records a `return` movement that corrects each line's exact original movement (`corrects_movement_id`), so the stock returns exactly once; the engine's opposite-direction and one-correction-per-movement rules make a double restore structurally impossible. Corrections may touch an archived product — restoring the truth about stock that already moved is not new commercial activity. Negative stock remains permitted by the documented default; a sale may legitimately empty a shelf before the goods receipt is recorded.

**Walk-in by default.** A customer is optional (`customer_id` + `customer_name` snapshot, the ADR 0036 walk-in-bill precedent). `sold_on` is a calendar DATE stamped by the server alongside the `sold_at` UTC instant.

**Permissions and the terminal.** New `sale.view`, `sale.create`, `sale.void` keys, wired into system roles with migration backfill: admins get all three, members get view + create (selling is the member role's purpose at the counter), void is owner/admin. The web deliverable is a dedicated full-height POS terminal surface (product grid, cart, tender, printable receipt) plus a sales history and a printable, void-capable sale detail page, with the dashboard gaining POS sales aggregates.

## Alternatives Considered

- **Draft-first sales (invoice pattern)** — rejected for POS: a counter transaction completes in seconds; a draft state adds a lifecycle the terminal never exercises. Invoicing keeps its draft flow for non-POS billing.
- **Multi-tender / split payments now** — rejected: pulls the PLANNED Payments domain (Payment, PaymentAllocation, Refund) into this slice; single tender covers the common counter case and the sale table can gain allocations later.
- **Till sessions / shift open-close** — deferred: cash sessions sit at the Sales–Finance boundary (sales-domain doc) and need float, variance, and reconciliation design of their own; sales timestamps are sufficient for v1.
- **Client-supplied unit prices** — rejected: the server resolves the catalogue price; discounts are the only adjustment a terminal may make. Price-book overrides and per-branch pricing are future work.

## Consequences

### Positive

- Sales/POS moves from PLANNED to implemented alongside its stock effects, completing the commercial loop: purchase receipt in, sale out.
- Correction semantics are structural: voiding cannot over-restore stock because the engine enforces one correction per movement.
- The dashboard gets honest sales aggregates (voided sales drop out) without a reporting schema change.

### Negative / Trade-offs

- No returns/refunds yet: giving stock back for a genuine (non-mistake) return waits for the SalesReturn design; until then only a full void exists.
- Single tender cannot record part-paid credit sales; the amount-paid columns will coexist with future allocations.
- Cash reconciliation is blind until till sessions exist; the audit event carries the totals but no drawer state.

## Security / Tenancy Impact

Both tables carry `organization_id`; the service re-resolves products, customers, and locations through organization-scoped queries and rejects cross-tenant references with 422/404. Permissions `sale.view/create/void` are wired into system roles with migration backfill; writes sit behind `verified-writes` and `idempotency` middleware; audit events `sales.sale_recorded` / `sales.sale_voided` carry document number, totals, and line counts (never card data — methods are records of channel only).

## Offline / Data Impact

Create and void are idempotency-protected, so a retry cannot double-sell or double-restore stock, and the `Idempotency-Key` + in-transaction sequence allocation means a replay cannot consume two numbers. The web terminal is a connected client (ADR 0034 Phase 1): an offline counter fails visibly and retries with the same key. The local-first POS direction (ADR 0012, device identity) remains the future path for offline selling.

## References

- `docs/domain/sales-domain.md`, `docs/domain/inventory-domain.md`, `docs/domain/payments-domain.md`, `docs/domain/domain-relationships.md`, `docs/domain/tenant-scoping.md`
- `docs/adr/0033-catalogue-and-inventory-foundation.md` (movements, corrections), `docs/adr/0035-purchasing-goods-receipt-foundation.md` (finalized-on-creation, numbering), `docs/adr/0036-invoicing-foundation.md` (declared calculation, tax snapshot, walk-in), `docs/adr/0014-financial-data-representation.md`

## Supersedes / Superseded By

None.
