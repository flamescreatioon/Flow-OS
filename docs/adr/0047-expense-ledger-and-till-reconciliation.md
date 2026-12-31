# ADR 0047: Expense Ledger Posting and Till Reconciliation

Status: ACCEPTED
Date: 2026-12-31

## Context

ADR 0039 deferred ledger effects for expenses until the accounting ledger existed, and ADR 0046 delivered the double-entry ledger (accounts, balanced journal entries (`JE-`), reversing voids) and derived cash/till sessions (`CSH-`). Since then expenses have been operational records only: recording or voiding an expense posts nothing, and a cash expense paid out of the drawer does not reduce a session's expected cash. That leaves the ledger's operating-expense account empty and the till count overstated whenever cash leaves as an expense.

## Decision

**Every recorded expense posts a balanced journal entry.** On creation, `LedgerService::postExpense` writes one entry in the same transaction as the expense: debit `5100` Operating expenses for the full amount, credit the payment method account (`1000` Cash on hand, `1010` Bank, `1020` Card clearing, `1090` Other payment channels) for the same amount. The chart gains one new account: `5100` Operating expenses (type Expense). Entries are tagged `source_type = expense` with `source_id = expense id`.

**Edits repost, voids reverse.** Only ledger-relevant field changes (`amount`, `payment_method`) touch the journal: an edit that moves either posts a reversing entry for the live entry and then posts a fresh entry with the new figures, inside the same transaction as the update. An edit to the description, payee, date, category, or note leaves the journal untouched.

**Void is the reversal trigger.** Voiding an expense posts a reversing entry (`source_type = expense_reversal`) that mirrors the latest live entry and references it via `reverses_journal_entry_id`, exactly as a payment void does. Both entries are retained; posted entries are never edited or deleted.

**Cash expenses reduce expected till cash.** `CashSessionService::expectedCash` subtracts the amount of recorded cash-method expenses whose `spent_on` calendar date falls inside the session window (compared date-to-date, because `spent_on` carries a date cast stored with a midnight time part in SQLite). Non-cash expenses never affect the till; voided expenses stop counting.

**No approval workflow in this phase.** ADR 0039's recorded/voided lifecycle is unchanged; adding submit/approve states would change the editability contract and is left for a later slice.

## Alternatives Considered

- Per-category expense accounts: rejected for now — requires category-to-account configuration; a single `5100` Operating expenses account keeps the chart fixed and the reporting roll-up simple.
- Recomputing expected cash from ledger account `1000` instead of the expense/payment tables: rejected — the existing session derivation already reads the movement tables directly and stays consistent with sales and refunds; the ledger remains a derived-boundary record.
- Reposting only the delta for amount edits: rejected — a single reversal-plus-repost keeps the audit trail explicit and matches the payment void pattern.

## Consequences

- Expenses now appear in account balances (`5100`) and in the ledger read API (`/ledger/accounts`, `/ledger/journal-entries`).
- An expense whose posting cannot be written is not recorded at all (same transaction).
- A session's expected cash includes cash expenses paid during the window, closing the till-variance gap.
- Bank accounts, transfers, accounting periods, statements, and other commercial posting rules remain future work.
