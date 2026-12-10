Guide-DataBase-Backup — live database corrections

Purpose

This tree holds one-off correction packs for the live MySQL database. Each subfolder targets a single topic. Nothing here runs automatically when the MRP application starts. Scripts only change the database when you run them on the server with mysql or node.

Source register

SI_Invoice_Register_clean.csv (invoice register export). Default path on the Mac used for staging: /Users/prom2/Downloads/SI_Invoice_Register_clean.csv. On the server set INVOICE_REGISTER_CSV to the copy you upload.

Shared connection file

Guide-DataBase-Backup/lib/load-live-env.js reads live-db.env in each folder (DB_HOST, DB_PORT, DB_USER, DB_PASS, DB_NAME).

Folders and what they fix

correct_sales_orders_commands/
Wrong sales order numbers (invoice-style ids corrected to SO-nnn), merge duplicate SO-2001 and SO-2009 rows, set affected orders to pending. SQL only.

correct_customers_commands/
Customer identifier normalisation (example 80-20 vs 80:20). SQL only.

correct_po_link/
Customer PO on sales orders and matching invoices from the CSV PO column (not supplier purchase orders in the PO module). generate_correct_po_sql.js writes CHANGES.md and correct_customer_po.sql.

correct_items_record/
Item catalog names, revisions, subtitles, and sales order lines (qty, unit price, line total, shipped dates) from the register. apply_items_from_register.js with --dry-run then --apply. audit_items_from_register.js checks results. Optional run_calculator_pricing_audit.sh for manual vs calculator pricing review.

correct_invoice_linking/
Link invoices.sales_order_id to the sales order from the register. Not applied on staging in this project phase unless you choose to run it.

Typical live flow per folder

1. Edit live-db.env and set DB_PASS
2. source live-db.env
3. Run generator or dry-run and read CHANGES.md
4. mysqldump backup of touched tables
5. Apply SQL or node --apply
6. Run verify SQL or audit script

Application code

Files under backend/src/scripts/ (for example auditRegisterSoCalculatorPricing.ts) are optional audit tools. They are not imported by the running API. Deleting Guide-DataBase-Backup or those scripts does not change application behaviour. Only executing the scripts against live MySQL changes data.

After go-live

You may archive or delete Guide-DataBase-Backup on the server once corrections are applied, verified, and backed up. Keep a copy of CHANGES.md, AUDIT_REPORT.md, and database backups for your records.
