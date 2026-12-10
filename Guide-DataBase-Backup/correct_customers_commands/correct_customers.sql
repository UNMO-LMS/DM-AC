START TRANSACTION;

UPDATE customers
SET customerName = '80:20 Procurement Services Ltd'
WHERE id = 14 AND customerName = '80-20 Procurement Services Ltd';

UPDATE sales_orders
SET customer_name = '80:20 Procurement Services Ltd'
WHERE customer_id = 14;

COMMIT;
