Items and SO lines from invoice register

Source file: SI_Invoice_Register_clean.csv

Local staging

cd /Volumes/Hamza/GitHub/mrpsystem
export DB_NAME=ampracore_staging DB_USER=root DB_PASS=
export INVOICE_REGISTER_CSV=/Users/prom2/Downloads/SI_Invoice_Register_clean.csv

node Guide-DataBase-Backup/correct_items_record/apply_items_from_register.js --dry-run
node Guide-DataBase-Backup/correct_items_record/apply_items_from_register.js --apply
node Guide-DataBase-Backup/correct_items_record/audit_items_from_register.js

/Applications/XAMPP/xamppfiles/bin/mysql -u root ampracore_staging < Guide-DataBase-Backup/correct_items_record/verify_items_from_register.sql

Live server

cd Guide-DataBase-Backup/correct_items_record
nano live-db.env
set -a && source live-db.env && set +a
export INVOICE_REGISTER_CSV=/path/on/server/SI_Invoice_Register_clean.csv

node apply_items_from_register.js --dry-run
node audit_items_from_register.js

mysqldump -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" items sales_orders sales_order_items > items_so_backup_YYYYMMDD.sql

node apply_items_from_register.js --apply
node audit_items_from_register.js

mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" < verify_items_from_register.sql

Optional calculator vs manual audit (register SOs only)

chmod +x run_calculator_pricing_audit.sh
./run_calculator_pricing_audit.sh

Read CALCULATOR_PRICING_REPORT.md. Only run ./run_calculator_pricing_audit.sh --apply if the report lists rows under Convert to calculator. Otherwise invoice sell prices can be replaced by BOM cost if lines are switched to calculator without a price match.
