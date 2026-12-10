Items and sales order lines — pre-live summary

Scope

Only register sales orders from SI_Invoice_Register_clean.csv. Other sales orders in the database are not modified by this pack.

Item catalog

itemId is left as in the database when the part already exists. itemName is the part code without REV text in the name. revision holds Item Rev or Drawing Rev from the sheet. itemSubtitle is the part description.

Sales order lines

One line per register row for that sales order (excel_row order). Line number N/A on the sheet is ignored. item_title is the part code. item_subtitle is the description. Quantity, unit price, and line total come from the CSV. Shipped date is copied to ordered, production, ship-by, and delivery due on the line. Affected sales orders are set to status pending. They are not marked complete.

Pricing mode

The items apply script does not switch lines to calculator pricing. Register sell prices stay as manual (or unset mode with a stored price, which the UI treats as manual). A separate audit (run_calculator_pricing_audit.sh) compares BOM and routing cost to invoice prices. On staging, no line qualified for automatic switch to calculator because manufacturing cost did not match invoice unit price.

Staging audit result

audit_items_from_register.js reported PASS on line and catalog checks for 193 register rows. Six CSV rows were skipped (missing quantity or unit price). Eight extra sales order lines remain in the database on seven orders (not deleted because jobs may exist). Review orphans in AUDIT_REPORT.md.

Calculator audit staging result

92 register lines have both BOM and routing on the catalog item. Zero lines had calculator unit price equal to the invoice line price within tolerance. Sixteen lines were already pricing_mode calculator before this work.

Live commands

See RUN-LIVE.md in this folder.
