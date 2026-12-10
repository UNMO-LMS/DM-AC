-- Inventory v2 — TEST-EN8 cleanup (staging / local only; review before live)
-- Goal: one v2 list row (group parent), lengths on size children, legacy duplicate archived.

-- 1) Inspect all TEST-EN8 rows
SELECT
  id,
  itemId,
  itemName,
  status,
  is_group,
  parent_item_id,
  group_key,
  size_key,
  size_label,
  material_grade,
  outer_diameter,
  stock_length
FROM items
WHERE material_grade LIKE '%TEST-EN8%'
   OR itemName LIKE '%TEST-EN8%'
ORDER BY is_group DESC, parent_item_id IS NULL DESC, id;

-- 2) Archive legacy standalone duplicate (pre-v2 name only — adjust id if different)
UPDATE items
SET status = 'Archived'
WHERE id = 1373
  AND COALESCE(is_group, 0) = 0
  AND parent_item_id IS NULL
  AND (itemName = 'TEST-EN8' OR material_grade = 'TEST-EN8')
  AND group_key IS NULL;

-- 3) Remove stock length from group parent row (parents must not hold a single size length)
UPDATE items
SET stock_length = NULL
WHERE COALESCE(is_group, 0) = 1
  AND material_form IN ('Round Bar', 'Hollow Bar', 'Hex')
  AND material_grade LIKE '%TEST-EN8%';

-- 4) Link orphan size rows to group parent (if parent_item_id was never set)
UPDATE items AS child
INNER JOIN items AS parent
  ON parent.group_key = child.group_key
 AND COALESCE(parent.is_group, 0) = 1
SET child.parent_item_id = parent.id
WHERE child.size_key IS NOT NULL
  AND child.parent_item_id IS NULL
  AND child.group_key LIKE '%TEST-EN8%';

-- 5) Archive orphan size rows that still have no parent (should not appear on v2 list after app fix)
-- UPDATE items SET status = 'Archived'
-- WHERE size_key IS NOT NULL AND parent_item_id IS NULL AND material_grade LIKE '%TEST-EN8%';

-- 6) Parent catalog name = material grade only (not "Round Bar OD …" in itemName)
UPDATE items
SET itemName = TRIM(material_grade)
WHERE COALESCE(is_group, 0) = 1
  AND material_grade IS NOT NULL
  AND TRIM(material_grade) != ''
  AND inventory_category = 'Raw Material';

-- 7) Size rows inherit parent grade name; length stays on size_label
UPDATE items AS child
INNER JOIN items AS parent ON parent.id = child.parent_item_id
SET child.itemName = parent.itemName
WHERE child.parent_item_id IS NOT NULL
  AND COALESCE(parent.is_group, 0) = 1;
