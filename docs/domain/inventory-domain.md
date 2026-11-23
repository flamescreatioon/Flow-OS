# Inventory Domain

**Status: ARCHITECTED.** Inventory owns StockMovement, InventoryLocation, StockBalance/read model, StockAdjustment, StockTransfer, and StockCount direction. A Branch may contain one or more inventory locations; Branch and location are not interchangeable.

The invariant is absolute: stock state changes only through valid inventory movements. Stock balances are derived from, or transactionally maintained from, movement records. Counts create variance and explicit adjustment movements; transfers create linked source and destination movements; no client may overwrite canonical quantity.

Movement categories include opening, receipt, sale, returns, adjustment, transfer, and count correction. Negative-stock policy and valuation method are organization/product and future accounting decisions, not universal rules.

**Low stock.** A product carries an optional `reorder_point` (a policy stored on the product record, see [catalogue-domain.md](catalogue-domain.md)). The low-stock report is a pure read model: a product is low when its organization-wide quantity on hand — the sum of its derived balances across all locations — is below that point. A watched product with no balances reads as zero and is therefore low; unwatched products, archived products, and non-stocked products are never reported. The report writes nothing and computes no valuation; `last_unit_cost` shown alongside is the cost recorded on the most recent valued movement, derived history rather than a catalogue price.
