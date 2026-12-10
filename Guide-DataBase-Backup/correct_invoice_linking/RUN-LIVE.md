Run on live server (invoice to sales order link)

Edit live-db.env with DB_PASS.

cd Guide-DataBase-Backup/correct_invoice_linking
set -a && source live-db.env && set +a
export INVOICE_REGISTER_CSV=/path/on/server/SI_Invoice_Register_clean.csv
node generate_link_sql.js

Read CHANGES.md then backup and apply:

mysqldump -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" invoices > invoices_backup_YYYYMMDD.sql
mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" < link_invoices_to_sales_orders.sql
mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" < verify_invoice_links.sql

Audit only: node audit_by_sales_order.js
