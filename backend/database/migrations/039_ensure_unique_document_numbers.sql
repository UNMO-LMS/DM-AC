-- =============================================================================
-- Migration 039: Ensure Unique Document Numbers & Deduplicate Legacy Records
-- Applies to: quotations, sales_orders, purchase_orders, contracts, quality_inspections
-- =============================================================================

-- 1. Deduplicate any legacy quotations with identical quotation_number
UPDATE quotations q1
JOIN (
  SELECT quotation_number, MIN(id) AS keep_id
  FROM quotations
  WHERE quotation_number IS NOT NULL AND quotation_number != ''
  GROUP BY quotation_number
  HAVING COUNT(*) > 1
) q2 ON q1.quotation_number = q2.quotation_number AND q1.id > q2.keep_id
SET q1.quotation_number = CONCAT(q1.quotation_number, '-DUP', q1.id);

-- 2. Deduplicate legacy sales orders with identical sales_order_number
UPDATE sales_orders s1
JOIN (
  SELECT sales_order_number, MIN(id) AS keep_id
  FROM sales_orders
  WHERE sales_order_number IS NOT NULL AND sales_order_number != ''
  GROUP BY sales_order_number
  HAVING COUNT(*) > 1
) s2 ON s1.sales_order_number = s2.sales_order_number AND s1.id > s2.keep_id
SET s1.sales_order_number = CONCAT(s1.sales_order_number, '-DUP', s1.id);

-- 3. Deduplicate legacy purchase orders with identical po_number
UPDATE purchase_orders p1
JOIN (
  SELECT po_number, MIN(id) AS keep_id
  FROM purchase_orders
  WHERE po_number IS NOT NULL AND po_number != ''
  GROUP BY po_number
  HAVING COUNT(*) > 1
) p2 ON p1.po_number = p2.po_number AND p1.id > p2.keep_id
SET p1.po_number = CONCAT(p1.po_number, '-DUP', p1.id);

-- 4. Deduplicate legacy contracts with identical contractNo
UPDATE contracts c1
JOIN (
  SELECT contractNo, MIN(id) AS keep_id
  FROM contracts
  WHERE contractNo IS NOT NULL AND contractNo != ''
  GROUP BY contractNo
  HAVING COUNT(*) > 1
) c2 ON c1.contractNo = c2.contractNo AND c1.id > c2.keep_id
SET c1.contractNo = CONCAT(c1.contractNo, '-DUP', c1.id);

-- 5. Deduplicate legacy quality inspections with identical inspectionNumber
UPDATE quality_inspections q1
JOIN (
  SELECT inspectionNumber, MIN(id) AS keep_id
  FROM quality_inspections
  WHERE inspectionNumber IS NOT NULL AND inspectionNumber != ''
  GROUP BY inspectionNumber
  HAVING COUNT(*) > 1
) q2 ON q1.inspectionNumber = q2.inspectionNumber AND q1.id > q2.keep_id
SET q1.inspectionNumber = CONCAT(q1.inspectionNumber, '-DUP', q1.id);

-- 6. Add UNIQUE indices (safe if already exist via IGNORE or procedures)
-- For quotations:
SET @exist := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'quotations' AND column_name = 'quotation_number' AND non_unique = 0);
SET @sqlstmt := IF(@exist = 0, 'ALTER TABLE quotations ADD UNIQUE INDEX idx_quotations_quotation_number (quotation_number)', 'SELECT "quotations unique index already exists"');
PREPARE stmt FROM @sqlstmt;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- For sales_orders:
SET @exist := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'sales_orders' AND column_name = 'sales_order_number' AND non_unique = 0);
SET @sqlstmt := IF(@exist = 0, 'ALTER TABLE sales_orders ADD UNIQUE INDEX idx_sales_orders_so_number (sales_order_number)', 'SELECT "sales_orders unique index already exists"');
PREPARE stmt FROM @sqlstmt;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- For purchase_orders:
SET @exist := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'purchase_orders' AND column_name = 'po_number' AND non_unique = 0);
SET @sqlstmt := IF(@exist = 0, 'ALTER TABLE purchase_orders ADD UNIQUE INDEX idx_purchase_orders_po_number (po_number)', 'SELECT "purchase_orders unique index already exists"');
PREPARE stmt FROM @sqlstmt;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- For contracts:
SET @exist := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'contracts' AND column_name = 'contractNo' AND non_unique = 0);
SET @sqlstmt := IF(@exist = 0, 'ALTER TABLE contracts ADD UNIQUE INDEX idx_contracts_contract_no (contractNo)', 'SELECT "contracts unique index already exists"');
PREPARE stmt FROM @sqlstmt;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- For quality_inspections:
SET @exist := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'quality_inspections' AND column_name = 'inspectionNumber' AND non_unique = 0);
SET @sqlstmt := IF(@exist = 0, 'ALTER TABLE quality_inspections ADD UNIQUE INDEX idx_quality_inspections_number (inspectionNumber)', 'SELECT "quality_inspections unique index already exists"');
PREPARE stmt FROM @sqlstmt;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
