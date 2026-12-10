SELECT so.id, so.sales_order_number, so.customer_po
FROM sales_orders so
WHERE so.sales_order_number REGEXP '^SO-[0-9]+$'
ORDER BY CAST(SUBSTRING(so.sales_order_number, 4) AS UNSIGNED);

SELECT COUNT(*) AS sos_with_customer_po
FROM sales_orders
WHERE customer_po IS NOT NULL AND TRIM(customer_po) != '';
