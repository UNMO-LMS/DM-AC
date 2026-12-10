START TRANSACTION;

UPDATE sales_orders SET sales_order_number = 'SO-1333', status = 'pending' WHERE sales_order_number = 'INV-SO1333-01';
UPDATE sales_orders SET sales_order_number = 'SO-1324', status = 'pending' WHERE sales_order_number = 'INV-SO1324-01';
UPDATE sales_orders SET sales_order_number = 'SO-1300', status = 'pending' WHERE sales_order_number = 'IN-SO1300-01';
UPDATE sales_orders SET sales_order_number = 'SO-1314', status = 'pending' WHERE sales_order_number = 'IN-SO1314-01';
UPDATE sales_orders SET sales_order_number = 'SO-2005', status = 'pending' WHERE sales_order_number = 'INV-SO2005-01';
UPDATE sales_orders SET sales_order_number = 'SO-2003', status = 'pending' WHERE sales_order_number = 'SO2003-01';
UPDATE sales_orders SET sales_order_number = 'SO-2006', status = 'pending' WHERE sales_order_number = 'INV-SO2006-01';
UPDATE sales_orders SET sales_order_number = 'SO-2002', status = 'pending' WHERE sales_order_number = 'INV-SO2002-01';
UPDATE sales_orders SET sales_order_number = 'SO-2010', status = 'pending' WHERE sales_order_number = 'IN-SO2010-01';

SET @so2001_keep = (SELECT id FROM sales_orders WHERE sales_order_number = 'INV-SO2001-01' LIMIT 1);

UPDATE sales_order_items
SET sales_order_id = @so2001_keep
WHERE sales_order_id IN (
  SELECT id FROM (
    SELECT id FROM sales_orders
    WHERE sales_order_number IN ('IN-SO2001-04', 'IN- SO2001-05', 'SO2001-03', 'SO2001-02')
  ) AS so2001_dupes
);

UPDATE sales_orders
SET sales_order_number = 'SO-2001', status = 'pending', customer_po = '17158352'
WHERE id = @so2001_keep;

DELETE FROM sales_orders
WHERE sales_order_number IN ('IN-SO2001-04', 'IN- SO2001-05', 'SO2001-03', 'SO2001-02');

SET @so2009_keep = (SELECT id FROM sales_orders WHERE sales_order_number = 'IN-SO2009-01' LIMIT 1);

UPDATE sales_order_items
SET sales_order_id = @so2009_keep
WHERE sales_order_id = (
  SELECT id FROM (
    SELECT id FROM sales_orders WHERE sales_order_number = 'IN-SO2009-02' LIMIT 1
  ) AS so2009_dupe
);

UPDATE sales_orders
SET sales_order_number = 'SO-2009', status = 'pending'
WHERE id = @so2009_keep;

DELETE FROM sales_orders WHERE sales_order_number = 'IN-SO2009-02';

COMMIT;
