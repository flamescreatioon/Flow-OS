# Payments Domain

**Status: PARTIAL.** Payments owns Payment, PaymentAllocation, PaymentMethod configuration direction, and Refund. A payment is settlement, not a sale or invoice. One sale/invoice may have zero, one, or many allocations; split and partial settlement are required architectural directions.

Implemented so far (ADR 0045): recorded/voided payments with a direction (`in` from a customer, `out` to a supplier), method, currency, and counterparty; allocations against a sale, sale return, or issued invoice with curating `settlement_target`; server-authored amounts as the sum of allocations; derived unsettled balances (document total minus live allocations); `PAY-` organization-scoped numbering; `payment.view/create/void` permissions; and terminal void that releases the settled balance. Split settlement across several documents in one payment is supported; supplier payouts, cash-session reconciliation, and the ledger remain future work.

Payment methods support configured cash, bank transfer, card/terminal, mobile money, credit, and other methods without embedding provider choices in the domain. Providers belong integration adapters. Refunds and reversals are traceable correction records, never payment deletion.
