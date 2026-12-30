# ADR 0041: Sale Returns and Refunds

Status: ACCEPTED
Date: 2026-11-09

## Context

ADR 0040 delivered finalized-on-creation POS sales and deferred genuine returns: "No returns/refunds yet: giving stock back for a genuine (non-mistake) return waits for the SalesReturn design; until then only a full void exists." The sales domain doc already assigns Sales ownership of `SalesReturn` and requires finalized sales to be voided/returned/refunded, never deleted. The current-domain audit lists returns and refunds as the next POS gap.

The pieces that make a return slice possible are live: the inventory movement engine with a `return` category (ADR 0033), the declared exact calculation (ADR 0036), organization-scoped document numbering (ADR 0035), the void-with-evidence pattern (ADRs 0036/0039/0040), and idempotent write middleware. The Payments domain (allocation, refunds, credit) remains PLANNED, so money movement is still recorded as a channel and an amount, not as an allocation ledger.

This decision defines the return slice: a partial or full return of a finalized sale, with server-prorated refunds and stock restored through the movement engine.

## Decision

**A return is recorded on creation and is append-only.** `sale_returns` + `sale_return_lines` are written with all stock effects in one transaction, exactly like a sale. The lifecycle is `recorded`; there is no update or delete path. A mistake would be corrected by a future reversal document, not by editing history. Returns get an organization-scoped sequential `SRT-000001` number from the shared `document_sequences` allocator, assigned inside the writing transaction.

**A return references one finalized sale and states quantities, never money.** The client sends, per line, the `sale_line_id` and the returned magnitude. The server:

1. locks the sale row, so two concurrent returns cannot consume the same remaining quantity;
2. derives the already-returned quantity of each line from the recorded return lines;
3. rejects a line that does not belong to the sale, appears twice in the request, is zero/negative, or exceeds what remains;
4. prorates each line's `line_total`, `discount`, and `tax_amount` by the returned quantity ratio with half-up rounding once at the unit price scale;
5. sums the document totals and records the refund.

A full return of a line reproduces the sold values exactly, so a full return can never refund more than was charged. Tax mode is inherited from the sale: exclusive tax is refunded on top of the line totals, inclusive tax sits inside them.

**Stock comes back through the engine, but not as a correction.** Each stocked returned line records a `return`-category movement at the sale's location with the return id as `reference`. It deliberately does **not** set `corrects_movement_id`: a partial return must not consume the one-correction-per-movement slot that a void needs, and a return is a new commercial fact (goods came back), not a correction of the sale. The engine's `allow_archived_product` flag is set, because restoring stock that already moved is not new commercial activity — the same rule void uses for corrections.

**A void and a return are mutually exclusive.** A voided sale cannot be returned. A sale with any recorded return cannot be voided, because a void restores the whole sale and would restore the already-returned quantity a second time. The sale's remaining lines are returned instead. Both checks run under the sale row lock.

**Refunds record a channel and an amount, not a payment allocation.** `refund_method` defaults to the sale's payment method (`cash | bank_transfer | card | other`) and `refund_total` is server-authored. There is no refund ledger yet; when the Payments domain lands, a recorded return becomes the document a real refund allocation references.

**Permissions and surfaces.** New `sale_return.view` and `sale_return.create` keys, wired into system roles with migration backfill: admins get both, members get view only (refunding money out of the drawer is more sensitive than selling). The sale detail API embeds its returns, and the sale detail page gains a return form with a per-line remaining quantity, a refund method, an optional reason, and a display-only refund estimate; recorded returns are listed with their document numbers and refund totals. The dashboard's sales card reports **net** sales (finalized sales less refunds) and exposes `returns_total` / `returns`; the six-month sales trend subtracts returns in their return month.

## Alternatives Considered

- **Reuse `sale.void`** — rejected: void is a mistake correction that restores everything and is terminal. A return is a commercial event for goods that legitimately came back, often partial, and must stay distinguishable in history and in reporting.
- **Let the client state the refund amount** — rejected: the server owns the money. A terminal could otherwise over-refund; the price/discount/tax snapshots are already on the sold lines.
- **Correct the original sale movement per returned line** — rejected: the engine permits one correction per movement, so a partial return would block a later void or a second partial return. A return movement is the honest category.
- **A refund ledger now** — deferred: that is the PLANNED Payments domain's allocation design. Recording the channel and the amount keeps the return document complete without inventing a second ledger.
- **Return without a sale reference (blind return)** — rejected for this slice: it needs its own price-resolution and fraud rules. Every return currently points at the sale that sold the goods.

## Consequences

### Positive

- The commercial loop closes: sell, partially return, return the rest, with exact proration and stock that always sums back to zero.
- Returns are visible on the sale they belong to and reduce net sales in reporting immediately.
- Correction semantics remain structural: void and return cannot double-restore stock.

### Negative / Trade-offs

- No exchange flow or store credit: refunds are money-back only until Payments and credit exist.
- The dashboard reports net sales; a month with heavy returns can show a negative trend point. This is honest, not clamped.
- Returns are append-only with no reversal document yet; an operator mistake needs a future correction design.
- Restocking assumes the goods go back to the sale's location; per-line return locations wait for a warehouse workflow.

## Security / Tenancy Impact

Both tables carry `organization_id`; the service re-resolves the sale and its lines through organization-scoped queries and rejects cross-tenant references with 404/422. Permissions `sale_return.view/create` are wired into system roles with migration backfill; writes sit behind `verified-writes` and `idempotency`. Audit event `sales.return_recorded` carries the sale and return document numbers, line count, refund total, and refund method — never customer payment credentials (methods are channel records only).

## Offline / Data Impact

Create is idempotency-protected: replaying the same key returns the original return instead of restoring stock twice or consuming two numbers. The web surface is a connected client (ADR 0034 Phase 1); an offline counter fails visibly and retries with the same key. `returned_on` / `returned_at` follow ADR 0015 (local calendar date plus UTC instant).

## References

- `docs/domain/sales-domain.md`, `docs/domain/inventory-domain.md`, `docs/domain/payments-domain.md`, `docs/domain/domain-relationships.md`, `docs/domain/tenant-scoping.md`
- `docs/adr/0033-catalogue-and-inventory-foundation.md` (movements, corrections, archived products), `docs/adr/0035-purchasing-goods-receipt-foundation.md` (numbering), `docs/adr/0036-invoicing-foundation.md` (declared calculation, tax modes), `docs/adr/0040-sales-pos-foundation.md` (sale lifecycle, void), `docs/adr/0014-financial-data-representation.md`, `docs/adr/0015-date-time-and-localization.md`

## Supersedes / Superseded By

None.
