Run on live server (sales order numbers)

Fixes invoice-style sales_order_number to SO-nnn and merges SO-2001 and SO-2009. SQL is in correct_sales_orders.sql.

live-db.env

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=u885961279_strategic_user
DB_PASS=your_password_here
DB_NAME=u885961279_strategic_db

Backup and apply

cd Guide-DataBase-Backup/correct_sales_orders_commands
set -a && source live-db.env && set +a
mysqldump -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" sales_orders sales_order_items > so_backup_YYYYMMDD.sql
mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" < correct_sales_orders.sql
mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" < verify_sales_orders.sql
