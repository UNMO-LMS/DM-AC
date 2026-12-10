SELECT id, sales_order_number, status, customer_po
FROM sales_orders
WHERE sales_order_number IN (
  'SO-1300','SO-1314','SO-1324','SO-1333','SO-2001','SO-2002','SO-2003',
  'SO-2005','SO-2006','SO-2009','SO-2010'
)
ORDER BY sales_order_number;

SELECT sales_order_id, COUNT(*) AS line_count
FROM sales_order_items
WHERE sales_order_id IN (
  SELECT id FROM sales_orders WHERE sales_order_number IN ('SO-2001','SO-2009')
)
GROUP BY sales_order_id;
