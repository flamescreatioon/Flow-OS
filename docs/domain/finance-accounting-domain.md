# Finance, Expenses, Cash, and Accounting Domain

**Status: PARTIAL.** Finance owns operational Expense, ExpenseCategory, payee/reference direction, CashAccount, BankAccount, cash/till sessions, transfers, and reconciliation direction. Accounting owns Account, JournalEntry, JournalLine, AccountingPeriod, and posting rules.

Accounting targets double entry: every posted journal entry has total debits equal to total credits. Commercial domains supply posting inputs/events; Accounting constructs and validates ledger records. Sales, Payments, Inventory, and Purchasing do not mutate arbitrary account balances. Inventory valuation and COGS method remain future decisions.

Implemented so far (ADRs 0039/0046): expense categories and voidable expenses; cash/till sessions (`CSH-`) opening with a float, closing once with counted cash, and deriving expected cash and variance from cash sales, cash refunds, and recorded cash payments in the window; and the ledger — organization-scoped accounts seeded with a fixed system chart, posted journal entries (`JE-`) and lines whose balances are derived, balanced payment posting (receipts to revenue/receivable, payouts to sales returns/purchases), and reversing entries on payment void. Expenses post to the ledger (ADR 0047): Dr `5100` Operating expenses Cr the payment method account, with reverse-and-repost on amount/method edits and reversal on void, and recorded cash expenses reduce a session's derived expected cash. Bank accounts, transfers, accounting periods, statements, and other commercial posting rules remain future work.

Simple operational adoption must remain possible before full accounting configuration. Financial statements derive from the ledger; operational reports may derive from commercial records.
