SELECT COUNT(*) AS total_invoices FROM invoices;
SELECT COUNT(*) AS with_xero_id FROM invoices WHERE xero_invoice_id IS NOT NULL AND xero_invoice_id != '';
SELECT COUNT(*) AS with_sales_order_id FROM invoices WHERE sales_order_id IS NOT NULL;

SELECT i.id, i.invoice_number, i.xero_invoice_number, i.sales_order_id, i.sales_order_number, so.sales_order_number AS actual_so
FROM invoices i
LEFT JOIN sales_orders so ON so.id = i.sales_order_id
WHERE i.sales_order_id IS NOT NULL
  AND (i.sales_order_number IS NULL OR UPPER(i.sales_order_number) != UPPER(so.sales_order_number));

SELECT i.id, i.invoice_number, i.xero_invoice_number, i.sales_order_id, so.sales_order_number
FROM invoices i
LEFT JOIN sales_orders so ON so.id = i.sales_order_id
WHERE i.xero_invoice_id IS NOT NULL
ORDER BY i.id;
