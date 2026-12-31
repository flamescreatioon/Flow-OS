# Current Domain Audit

| Area | Status | Current state |
|---|---|---|
| Platform identity/organization/branch | IMPLEMENTED | User, Organization, OrganizationMembership, Branch foundation exists. |
| Roles/permissions | PARTIAL | Membership role/status exists; full permission foundation is Sprint 1. |
| Device | ARCHITECTED | No lifecycle implementation. |
| Catalogue | IMPLEMENTED | Products, categories, and units of measure (ADR 0033). |
| Inventory | IMPLEMENTED | Movement engine with derived balances and corrections (ADR 0033). |
| Purchasing | PARTIAL | Suppliers and immutable goods receipts (ADR 0035); POs and returns are future. |
| Customers/Suppliers | IMPLEMENTED | Org master data with archive-not-delete (ADRs 0035/0036). |
| Sales/POS | PARTIAL | Finalized-on-creation sales with stock effects, single tender, web terminal, and append-only partial/full returns with prorated refunds and net sales (ADRs 0040/0041); tills, exchanges, and credit are future. |
| Invoicing | PARTIAL | Draft/issue/void with tax snapshots and delivery (ADR 0036); credit notes and settlement are future. |
| Payments | PARTIAL | Recorded/voided payments with direction, method, and document allocations; server-authored amounts and derived unsettled balances (ADR 0045); supplier payouts against goods receipts, settleable-document listing, cash sessions with derived expected cash and variance, and balanced double-entry journal posting with reversing voids (ADR 0046). |
| Expenses/Accounting | PARTIAL | Expense categories and voidable expenses (ADR 0039); cash sessions and a double-entry ledger posted from payments (ADR 0046); expense posting rules and statements are future. |
| Productivity | PLANNED | No implementation. |
| Reporting/analytics | ARCHITECTED | Non-authoritative direction only. |
| Sync | PARTIAL | Mobile prototype exists; approved protocol is unimplemented. |
| Audit | ARCHITECTED | Audit persistence is future. |

## Delivery sequence

1. Sprint 1: platform identity, organizations, branches, memberships, role/permission foundation, device/audit foundation.
2. Sprint 2: catalogue and inventory foundations.
3. Sprint 3: sales and POS workflows, payment foundations.
4. Sprint 4: production sync protocol and conflict handling.
5. Sprint 5: invoicing, finance, accounting, and commercial-to-ledger integrations.
