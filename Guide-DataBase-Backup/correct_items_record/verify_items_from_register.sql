-- Read-only checks after apply_items_from_register.js --apply
-- Compare line counts per SO (register has one row per invoice line).

SELECT so.sales_order_number,
       COUNT(soi.id) AS line_count,
       SUM(soi.total) AS sum_line_total,
       so.status
FROM sales_orders so
JOIN sales_order_items soi ON soi.sales_order_id = so.id
WHERE so.sales_order_number REGEXP '^SO-[0-9]+$'
GROUP BY so.id, so.sales_order_number, so.status
ORDER BY CAST(SUBSTRING(so.sales_order_number, 4) AS UNSIGNED);

-- Lines still titled like generic manufactured placeholder
SELECT so.sales_order_number, soi.id, soi.item_title, soi.quantity, soi.price, soi.item_id
FROM sales_order_items soi
JOIN sales_orders so ON so.id = soi.sales_order_id
WHERE soi.item_title LIKE 'Manufactured Part%'
ORDER BY so.sales_order_number, soi.id
LIMIT 50;
