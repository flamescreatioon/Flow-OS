# ADR 0046: Supplier Payouts, Cash Sessions, and Ledger Posting

Status: ACCEPTED
Date: 2026-12-31

## Context

ADR 0045 established settlement records, document allocations, and derived
balances, and deferred three pieces: supplier payouts, cash-session
reconciliation, and the ledger. Goods receipts carry a supplier obligation
(`total_cost`) with no way to pay it, cash sales and cash payments have no
till close, and every payment changes real money without an accounting entry.

`docs/domain/finance-accounting-domain.md` fixes the direction: Finance owns
cash/till sessions and reconciliation; Accounting owns accounts, journal
entries, and lines; every posted journal entry has total debits equal to total
credits; commercial domains supply posting inputs and never mutate arbitrary
account balances.

## Decision

**1. A supplier payout is an `out` payment settling a goods receipt.** The
settlement target list gains `goods_receipt`. A receipt (`in`) settles a sale
or an issued invoice; a payout (`out`) settles a recorded sale return or a
recorded goods receipt. If the client names a supplier it must match the
receipt's supplier; when the client omits the counterparty it is derived from
the settled document. Goods receipt totals are the payable amount, and the
derived-balance, partial-settlement, and terminal-void rules of ADR 0045 apply
unchanged.

**2. Cash sessions reconcile a till window.** A session opens with a counted
float and closes once with a counted cash total; only one session may be open
per organization. Expected cash is derived, not stored while open:

    opening_float
      + recorded cash payments received within the window
      - recorded cash payments paid out within the window
      + finalized cash sales (`grand_total`, the change returned is not till cash)
      - recorded cash sale-return refunds

Closing snapshots `expected_cash`, `counted_cash`, and `variance` (counted
minus expected). Voided payments and voided sales are excluded by their status.
Sessions are numbered `CSH-`; `cash_session.view/open/close` are the
authority, and opening/closing are audited.

**3. Payments post balanced double-entry journal entries.** The ledger has
organization-scoped accounts, posted journal entries, and lines; balances are
derived from lines, never stored. A fixed system chart is seeded lazily per
organization (`1000` cash, `1010` bank, `1020` card clearing, `1090` other
payment channels, `1100` accounts receivable, `2000` accounts payable, `4000`
sales revenue, `4100` sales returns, `5000` purchases). Posting runs inside the
payment transaction:

| Payment | Debit | Credit |
|---|---|---|
| Receipt settling a sale | method account | sales revenue |
| Receipt settling an invoice | method account | accounts receivable |
| Payout settling a sale return | sales returns | method account |
| Payout settling a goods receipt | purchases | method account |

Voiding posts a reversing entry that swaps debit and credit and references the
original entry; the original is never edited or deleted. Journal entries are
numbered `JE-` and audited as `accounting.journal_posted`. `ledger.view`
authorizes the read-only ledger API.

## Alternatives Considered

**Counted-only cash sessions.** Rejected: without a derived expected total
there is nothing to reconcile the count against.

**Storing the expected cash amount on the payment or session as it happens.**
Rejected: the same drift risk ADR 0045 rejected for document balances; it is
derived from statuses and the session window instead.

**Editing the journal entry on payment void.** Rejected: posted entries are
evidence; a reversal entry that references the original is audit-traceable and
keeps debits equal to credits over history.

**Posting every commercial document (sales, invoices, expenses, receipts) to
the ledger in this slice.** Deferred: payment posting proves the ledger
mechanics without needing the sales/invoice/expense posting rules and period
closing design. The service surface accepts further posting inputs later.

## Consequences

### Positive

- Goods receipts can be paid partially, fully, and split, with the same
  allocation semantics as customer receipts.
- A till can be opened, reconciled, and closed with an explicit variance,
  from the same cash movements the ledger posts.
- Cash and settlement accounts now reflect recorded payments, and a void leaves
  a traceable reversal rather than a gap.

### Negative / Trade-offs

- Expected cash sums several tables per read; acceptable at current volumes.
- A cash sale settled again through a payment allocation would count in both
  the till and the payment; the two settlement paths stay separate by design
  until POS emits payment records itself.
- Expenses are not till movements in this slice, so a cash expense does not
  reduce expected cash until expenses post to the ledger.

## Security / Tenancy Impact

Cash sessions, ledger accounts, journal entries, and lines all carry
`organization_id` and scope by the path organization. New permissions
`cash_session.view/open/close` and `ledger.view` are seeded into system roles
and backfilled for existing organizations. Allocation resolution still finds
documents only inside the caller's organization; supplier mismatch is rejected.

## Offline / Data Impact

Cash sessions and journal entries are server-side records written in the same
transaction as the payment; no client sync family is added for them. The
payment change feed entry still drives client refresh.

## References

- ADR 0045 (Payments Foundation)
- ADR 0040 (Sales/POS), ADR 0035 (Goods Receipts), ADR 0041 (Sale Returns)
- `docs/domain/payments-domain.md`, `docs/domain/finance-accounting-domain.md`

## Supersedes / Superseded By

Extends ADR 0045; supersedes the "supplier payouts, cash-session
reconciliation, and the ledger remain future work" note in that ADR.
