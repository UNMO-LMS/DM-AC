# Correct customer name (80:20)

`80-20 Procurement Services Ltd` → `80:20 Procurement Services Ltd` (customer id **14**, SO-1300 / SO-1314).

Put your MySQL password in `live-db.env` on the line `DB_PASS=`.

## Local XAMPP staging

```bash
/Applications/XAMPP/xamppfiles/bin/mysql -u root ampracore_staging < /Volumes/Hamza/GitHub/mrpsystem/Guide-DataBase-Backup/correct_customers_commands/correct_customers.sql
/Applications/XAMPP/xamppfiles/bin/mysql -u root ampracore_staging < /Volumes/Hamza/GitHub/mrpsystem/Guide-DataBase-Backup/correct_customers_commands/verify_customers.sql
```

## Live (SSH on server, DB on 127.0.0.1)

```bash
cd /Volumes/Hamza/GitHub/mrpsystem/Guide-DataBase-Backup/correct_customers_commands
set -a && source live-db.env && set +a
mysqldump -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" customers sales_orders > customer_backup_before_fix.sql
mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" < correct_customers.sql
mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" < verify_customers.sql
```
