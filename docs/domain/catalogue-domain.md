# Catalogue Domain

**Status: ARCHITECTED.** Catalogue owns Product, Service, Category, UnitOfMeasure, optional Variant/Barcode, base/list Price, and tax classification direction. Product types may include stocked item, non-stocked item, service, and future bundle/composite; manufacturing/BOM is not designed here.

Catalogue describes what can be bought or sold. It does not own stock quantity, historical sale price, purchase cost, or accounting valuation. Units are organization-configurable and support quantities such as piece, carton, kg, litre, bag, roll, and pack.

A product carries a presentation description and an optional barcode. The barcode is unique inside an organization only — two businesses may stock the same manufacturer code — and is a lookup term at the POS terminal alongside name and SKU. A blank barcode means the product has none, not that it has an empty code.

A product may also carry a `reorder_point`. It is an inventory policy stored on the product record (the threshold a business watches per item), but it is read and evaluated by the inventory domain's low-stock report; catalogue itself computes nothing from it. See [inventory-domain.md](inventory-domain.md).

Transaction lines snapshot product reference, description, unit, price/tax/discount information as required. Historical commercial records must not render solely from current catalogue data.
