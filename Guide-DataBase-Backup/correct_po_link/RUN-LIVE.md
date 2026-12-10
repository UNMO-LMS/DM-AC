Run on live server (customer PO on sales orders)

Edit live-db.env in this folder with DB_PASS.

cd Guide-DataBase-Backup/correct_po_link
set -a && source live-db.env && set +a
node generate_correct_po_sql.js

Read CHANGES.md then backup and apply:

mysqldump -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" sales_orders invoices > po_backup_YYYYMMDD.sql
mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" < correct_customer_po.sql
mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" < verify_customer_po.sql
