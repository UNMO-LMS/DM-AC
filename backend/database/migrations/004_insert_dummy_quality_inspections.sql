-- Insert 20 dummy quality inspections
-- 7 for Purchase Orders, 7 for Items, 6 for Standalone

-- Delete existing dummy data to avoid duplicates
DELETE FROM quality_non_conformances WHERE inspection_id IN (SELECT id FROM quality_inspections WHERE inspectionNumber LIKE 'QC-2026-%');
DELETE FROM quality_inspection_tests WHERE inspection_id IN (SELECT id FROM quality_inspections WHERE inspectionNumber LIKE 'QC-2026-%');
DELETE FROM quality_inspection_checklist WHERE inspection_id IN (SELECT id FROM quality_inspections WHERE inspectionNumber LIKE 'QC-2026-%');
DELETE FROM quality_inspections WHERE inspectionNumber LIKE 'QC-2026-%';

-- First, get the current year and generate inspection numbers
SET @year = YEAR(NOW());

-- Insert 7 Purchase Order Inspections
INSERT INTO quality_inspections (
  inspectionNumber, inspection_type, status, priority, inspector_name, inspected_by_user_id,
  inspection_date, scheduled_date, completion_date,
  related_purchase_order_id, related_purchase_order_item_id,
  item_number, item_description, batch_number, lot_number,
  quantity_inspected, quantity_passed, quantity_failed, sample_size, sample_method,
  overall_result, defect_count, critical_defects, major_defects, minor_defects,
  notes, recommendations, corrective_actions, created_at, updated_at
) VALUES
-- PO Inspection 1
('QC-2026-0001', 'Incoming', 'Passed', 'Medium', 'John Smith', NULL,
 NOW() - INTERVAL 5 DAY, NOW() - INTERVAL 6 DAY, NOW() - INTERVAL 5 DAY,
 1, NULL, 'IT#0025', 'Graphite Rod', 'BATCH-2026-001', 'LOT-001',
 130, 125, 5, 30, 'Random',
 'Pass', 5, 0, 2, 3,
 'All items received in good condition. Minor packaging issues noted.',
 'Continue monitoring supplier quality.',
 NULL, NOW() - INTERVAL 5 DAY, NOW() - INTERVAL 5 DAY),

-- PO Inspection 2
('QC-2026-0002', 'Incoming', 'Failed', 'High', 'Sarah Johnson', NULL,
 NOW() - INTERVAL 4 DAY, NOW() - INTERVAL 5 DAY, NOW() - INTERVAL 4 DAY,
 2, NULL, 'IT#0026', 'Eraser', 'BATCH-2026-002', 'LOT-002',
 100, 85, 15, 25, 'AQL',
 'Fail', 18, 3, 8, 7,
 'Multiple defects found in packaging and product quality.',
 'Review supplier quality standards. Request replacement batch.',
 'Supplier notified. Replacement shipment requested.', NOW() - INTERVAL 4 DAY, NOW() - INTERVAL 4 DAY),

-- PO Inspection 3
('QC-2026-0003', 'Incoming', 'Passed', 'Medium', 'Michael Brown', NULL,
 NOW() - INTERVAL 3 DAY, NOW() - INTERVAL 4 DAY, NOW() - INTERVAL 3 DAY,
 1, NULL, 'IT#0027', 'Metal Ferrule', 'BATCH-2026-003', 'LOT-003',
 200, 198, 2, 50, 'Random',
 'Pass', 2, 0, 1, 1,
 'Excellent quality. Minor cosmetic defects only.',
 'Maintain current supplier relationship.',
 NULL, NOW() - INTERVAL 3 DAY, NOW() - INTERVAL 3 DAY),

-- PO Inspection 4
('QC-2026-0004', 'Incoming', 'In Progress', 'Low', 'Emily Davis', NULL,
 NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 3 DAY, NULL,
 3, NULL, 'IT#0024', 'Wood Stick', 'BATCH-2026-004', 'LOT-004',
 50, 0, 0, 20, '100%',
 NULL, 0, 0, 0, 0,
 'Inspection in progress. Preliminary results look good.',
 NULL, NULL, NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 1 HOUR),

-- PO Inspection 5
('QC-2026-0005', 'Incoming', 'Passed', 'Medium', 'David Wilson', NULL,
 NOW() - INTERVAL 7 DAY, NOW() - INTERVAL 8 DAY, NOW() - INTERVAL 7 DAY,
 2, NULL, 'IT#0023', 'Pencil', 'BATCH-2026-005', 'LOT-005',
 150, 148, 2, 40, 'Random',
 'Pass', 2, 0, 0, 2,
 'Good quality overall. Minor scratches on some units.',
 'Continue standard inspection procedures.',
 NULL, NOW() - INTERVAL 7 DAY, NOW() - INTERVAL 7 DAY),

-- PO Inspection 6
('QC-2026-0006', 'Incoming', 'Pending', 'Medium', 'Lisa Anderson', NULL,
 NOW() + INTERVAL 1 DAY, NOW() + INTERVAL 1 DAY, NULL,
 1, NULL, 'IT#0025', 'Graphite Rod', 'BATCH-2026-006', 'LOT-006',
 0, 0, 0, 0, NULL,
 NULL, 0, 0, 0, 0,
 'Scheduled for tomorrow.',
 NULL, NULL, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),

-- PO Inspection 7
('QC-2026-0007', 'Incoming', 'Rejected', 'Critical', 'Robert Taylor', NULL,
 NOW() - INTERVAL 6 DAY, NOW() - INTERVAL 7 DAY, NOW() - INTERVAL 6 DAY,
 3, NULL, 'IT#0027', 'Metal Ferrule', 'BATCH-2026-007', 'LOT-007',
 80, 45, 35, 30, 'AQL',
 'Fail', 42, 12, 18, 12,
 'Critical defects found. Multiple units do not meet specifications.',
 'Reject entire batch. Request full replacement.',
 'Batch rejected and returned to supplier.', NOW() - INTERVAL 6 DAY, NOW() - INTERVAL 6 DAY);

-- Insert 7 Item Inspections
INSERT INTO quality_inspections (
  inspectionNumber, inspection_type, status, priority, inspector_name, inspected_by_user_id,
  inspection_date, scheduled_date, completion_date,
  related_item_id,
  item_number, item_description, batch_number, lot_number,
  quantity_inspected, quantity_passed, quantity_failed, sample_size, sample_method,
  overall_result, defect_count, critical_defects, major_defects, minor_defects,
  notes, recommendations, corrective_actions, created_at, updated_at
) VALUES
-- Item Inspection 1
('QC-2026-0008', 'Final', 'Passed', 'Medium', 'Jennifer Martinez', NULL,
 NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 11 DAY, NOW() - INTERVAL 10 DAY,
 23,
 'IT#0023', 'Pencil', 'BATCH-FINAL-001', 'LOT-F-001',
 500, 495, 5, 100, 'Random',
 'Pass', 5, 0, 2, 3,
 'Final quality check completed. Ready for inventory.',
 'Maintain current production standards.',
 NULL, NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 10 DAY),

-- Item Inspection 2
('QC-2026-0009', 'In-Process', 'In Progress', 'High', 'Christopher Lee', NULL,
 NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 2 DAY, NULL,
 24,
 'IT#0024', 'Wood Stick', 'BATCH-IP-001', 'LOT-IP-001',
 200, 0, 0, 50, 'Random',
 NULL, 0, 0, 0, 0,
 'In-process inspection ongoing. Checking dimensional accuracy.',
 NULL, NULL, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 2 HOUR),

-- Item Inspection 3
('QC-2026-0010', 'Final', 'Failed', 'Medium', 'Amanda White', NULL,
 NOW() - INTERVAL 8 DAY, NOW() - INTERVAL 9 DAY, NOW() - INTERVAL 8 DAY,
 25,
 'IT#0025', 'Graphite Rod', 'BATCH-FINAL-002', 'LOT-F-002',
 300, 275, 25, 75, 'AQL',
 'Fail', 28, 5, 12, 11,
 'Quality issues detected in final inspection. Requires rework.',
 'Review production process for quality improvement.',
 'Items sent for rework. Production line reviewed.', NOW() - INTERVAL 8 DAY, NOW() - INTERVAL 8 DAY),

-- Item Inspection 4
('QC-2026-0011', 'Final', 'Passed', 'Low', 'Daniel Garcia', NULL,
 NOW() - INTERVAL 12 DAY, NOW() - INTERVAL 13 DAY, NOW() - INTERVAL 12 DAY,
 26,
 'IT#0026', 'Eraser', 'BATCH-FINAL-003', 'LOT-F-003',
 400, 398, 2, 80, 'Random',
 'Pass', 2, 0, 1, 1,
 'Excellent final quality. All specifications met.',
 'Continue current production methods.',
 NULL, NOW() - INTERVAL 12 DAY, NOW() - INTERVAL 12 DAY),

-- Item Inspection 5
('QC-2026-0012', 'In-Process', 'Passed', 'Medium', 'Jessica Thompson', NULL,
 NOW() - INTERVAL 9 DAY, NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 9 DAY,
 27,
 'IT#0027', 'Metal Ferrule', 'BATCH-IP-002', 'LOT-IP-002',
 250, 248, 2, 60, 'Random',
 'Pass', 2, 0, 0, 2,
 'In-process inspection passed. Continuing production.',
 'Maintain current quality standards.',
 NULL, NOW() - INTERVAL 9 DAY, NOW() - INTERVAL 9 DAY),

-- Item Inspection 6
('QC-2026-0013', 'Final', 'Passed', 'Medium', 'Kevin Rodriguez', NULL,
 NOW() - INTERVAL 11 DAY, NOW() - INTERVAL 12 DAY, NOW() - INTERVAL 11 DAY,
 23,
 'IT#0023', 'Pencil', 'BATCH-FINAL-004', 'LOT-F-004',
 350, 349, 1, 70, 'Random',
 'Pass', 1, 0, 0, 1,
 'Very good quality. Single minor defect found.',
 'Continue monitoring quality closely.',
 NULL, NOW() - INTERVAL 11 DAY, NOW() - INTERVAL 11 DAY),

-- Item Inspection 7
('QC-2026-0014', 'In-Process', 'Pending', 'Low', 'Michelle Harris', NULL,
 NOW() + INTERVAL 2 DAY, NOW() + INTERVAL 2 DAY, NULL,
 24,
 'IT#0024', 'Wood Stick', 'BATCH-IP-003', 'LOT-IP-003',
 0, 0, 0, 0, NULL,
 NULL, 0, 0, 0, 0,
 'Scheduled for in-process inspection.',
 NULL, NULL, NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY);

-- Insert 6 Standalone Inspections
INSERT INTO quality_inspections (
  inspectionNumber, inspection_type, status, priority, inspector_name, inspected_by_user_id,
  inspection_date, scheduled_date, completion_date,
  item_number, item_description, batch_number, lot_number,
  quantity_inspected, quantity_passed, quantity_failed, sample_size, sample_method,
  overall_result, defect_count, critical_defects, major_defects, minor_defects,
  notes, recommendations, corrective_actions, created_at, updated_at
) VALUES
-- Standalone Inspection 1
('QC-2026-0015', 'Outgoing', 'Passed', 'High', 'Brian Clark', NULL,
 NOW() - INTERVAL 13 DAY, NOW() - INTERVAL 14 DAY, NOW() - INTERVAL 13 DAY,
 'CUSTOM-001', 'Custom Product A', 'BATCH-CUSTOM-001', 'LOT-C-001',
 75, 73, 2, 20, '100%',
 'Pass', 2, 0, 1, 1,
 'Outgoing inspection completed. Ready for shipment.',
 'Product meets customer specifications.',
 NULL, NOW() - INTERVAL 13 DAY, NOW() - INTERVAL 13 DAY),

-- Standalone Inspection 2
('QC-2026-0016', 'Final', 'Failed', 'Critical', 'Nicole Lewis', NULL,
 NOW() - INTERVAL 14 DAY, NOW() - INTERVAL 15 DAY, NOW() - INTERVAL 14 DAY,
 'CUSTOM-002', 'Custom Product B', 'BATCH-CUSTOM-002', 'LOT-C-002',
 120, 95, 25, 40, 'AQL',
 'Fail', 30, 8, 15, 7,
 'Significant quality issues detected. Cannot proceed to shipment.',
 'Review production process and quality control measures.',
 'Entire batch held for review. Production stopped.', NOW() - INTERVAL 14 DAY, NOW() - INTERVAL 14 DAY),

-- Standalone Inspection 3
('QC-2026-0017', 'Incoming', 'Passed', 'Medium', 'Ryan Walker', NULL,
 NOW() - INTERVAL 15 DAY, NOW() - INTERVAL 16 DAY, NOW() - INTERVAL 15 DAY,
 'EXTERNAL-001', 'External Component X', 'BATCH-EXT-001', 'LOT-EXT-001',
 180, 178, 2, 45, 'Random',
 'Pass', 2, 0, 0, 2,
 'External component received. Quality acceptable.',
 'Continue current supplier relationship.',
 NULL, NOW() - INTERVAL 15 DAY, NOW() - INTERVAL 15 DAY),

-- Standalone Inspection 4
('QC-2026-0018', 'Outgoing', 'In Progress', 'High', 'Stephanie Hall', NULL,
 NOW() - INTERVAL 16 DAY, NOW() - INTERVAL 17 DAY, NULL,
 'CUSTOM-003', 'Custom Product C', 'BATCH-CUSTOM-003', 'LOT-C-003',
 90, 0, 0, 30, 'Random',
 NULL, 0, 0, 0, 0,
 'Outgoing inspection in progress. Checking all specifications.',
 NULL, NULL, NOW() - INTERVAL 16 DAY, NOW() - INTERVAL 3 HOUR),

-- Standalone Inspection 5
('QC-2026-0019', 'Final', 'Passed', 'Low', 'Thomas Young', NULL,
 NOW() - INTERVAL 17 DAY, NOW() - INTERVAL 18 DAY, NOW() - INTERVAL 17 DAY,
 'INTERNAL-001', 'Internal Component Y', 'BATCH-INT-001', 'LOT-INT-001',
 220, 219, 1, 55, 'Random',
 'Pass', 1, 0, 0, 1,
 'Final inspection passed. Quality standards met.',
 'Maintain current quality procedures.',
 NULL, NOW() - INTERVAL 17 DAY, NOW() - INTERVAL 17 DAY),

-- Standalone Inspection 6
('QC-2026-0020', 'Incoming', 'Draft', 'Medium', 'Victoria King', NULL,
 NOW() - INTERVAL 1 DAY, NOW() + INTERVAL 1 DAY, NULL,
 'EXTERNAL-002', 'External Component Z', 'BATCH-EXT-002', 'LOT-EXT-002',
 0, 0, 0, 0, NULL,
 NULL, 0, 0, 0, 0,
 'Draft inspection created. Awaiting materials.',
 NULL, NULL, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY);

-- Insert Non-Conformance Records for Failed/Rejected Inspections
-- For QC-2026-0002 (Failed PO Inspection)
INSERT INTO quality_non_conformances (
  inspection_id, defect_type, defect_description, defect_location, quantity_affected,
  root_cause, corrective_action, status, assigned_to, resolution_date, created_at, updated_at
) VALUES
((SELECT id FROM quality_inspections WHERE inspectionNumber = 'QC-2026-0002' LIMIT 1),
 'Critical', 'Packaging damage causing product contamination', 'Batches 15-20', 15,
 'Improper handling during transportation', 'Supplier to improve packaging. Quality team to verify.',
 'Resolved', 'Supplier Quality Team', NOW() - INTERVAL 3 DAY, NOW() - INTERVAL 4 DAY, NOW() - INTERVAL 3 DAY),
((SELECT id FROM quality_inspections WHERE inspectionNumber = 'QC-2026-0002' LIMIT 1),
 'Major', 'Product dimensions out of specification', 'Units 5-8', 8,
 'Manufacturing tolerance issue', 'Review manufacturing process. Adjust tolerances.',
 'In Progress', 'Production Manager', NULL, NOW() - INTERVAL 4 DAY, NOW() - INTERVAL 1 DAY);

-- For QC-2026-0007 (Rejected PO Inspection)
INSERT INTO quality_non_conformances (
  inspection_id, defect_type, defect_description, defect_location, quantity_affected,
  root_cause, corrective_action, status, assigned_to, resolution_date, created_at, updated_at
) VALUES
((SELECT id FROM quality_inspections WHERE inspectionNumber = 'QC-2026-0007' LIMIT 1),
 'Critical', 'Material composition does not meet specifications', 'Entire batch', 35,
 'Supplier quality control failure', 'Batch rejected and returned. Request replacement with proper certification.',
 'Closed', 'Procurement Team', NOW() - INTERVAL 4 DAY, NOW() - INTERVAL 6 DAY, NOW() - INTERVAL 4 DAY),
((SELECT id FROM quality_inspections WHERE inspectionNumber = 'QC-2026-0007' LIMIT 1),
 'Major', 'Surface finish defects throughout batch', 'Entire batch', 35,
 'Improper surface treatment process', 'Supplier notified. Quality agreement review required.',
 'Resolved', 'Supplier Quality Team', NOW() - INTERVAL 5 DAY, NOW() - INTERVAL 6 DAY, NOW() - INTERVAL 5 DAY);

-- For QC-2026-0010 (Failed Item Inspection)
INSERT INTO quality_non_conformances (
  inspection_id, defect_type, defect_description, defect_location, quantity_affected,
  root_cause, corrective_action, status, assigned_to, resolution_date, created_at, updated_at
) VALUES
((SELECT id FROM quality_inspections WHERE inspectionNumber = 'QC-2026-0010' LIMIT 1),
 'Critical', 'Critical dimensions out of tolerance', 'Units 10-15', 12,
 'Machine calibration drift', 'Machine recalibrated. Rework process initiated.',
 'Resolved', 'Production Supervisor', NOW() - INTERVAL 6 DAY, NOW() - INTERVAL 8 DAY, NOW() - INTERVAL 6 DAY),
((SELECT id FROM quality_inspections WHERE inspectionNumber = 'QC-2026-0010' LIMIT 1),
 'Major', 'Surface quality issues', 'Units 5-9', 9,
 'Material handling damage', 'Improved handling procedures implemented.',
 'Closed', 'Production Team', NOW() - INTERVAL 7 DAY, NOW() - INTERVAL 8 DAY, NOW() - INTERVAL 7 DAY);

-- For QC-2026-0016 (Failed Standalone Inspection)
INSERT INTO quality_non_conformances (
  inspection_id, defect_type, defect_description, defect_location, quantity_affected,
  root_cause, corrective_action, status, assigned_to, resolution_date, created_at, updated_at
) VALUES
((SELECT id FROM quality_inspections WHERE inspectionNumber = 'QC-2026-0016' LIMIT 1),
 'Critical', 'Functional test failure', 'Units 8-15', 8,
 'Component assembly error', 'Assembly process reviewed. Training provided to operators.',
 'Resolved', 'Assembly Supervisor', NOW() - INTERVAL 12 DAY, NOW() - INTERVAL 14 DAY, NOW() - INTERVAL 12 DAY),
((SELECT id FROM quality_inspections WHERE inspectionNumber = 'QC-2026-0016' LIMIT 1),
 'Major', 'Cosmetic defects affecting appearance', 'Units 1-7, 16-22', 15,
 'Finishing process issue', 'Finishing procedures updated. Quality checkpoints added.',
 'Resolved', 'Quality Manager', NOW() - INTERVAL 13 DAY, NOW() - INTERVAL 14 DAY, NOW() - INTERVAL 13 DAY);

-- Insert some Test Results for various inspections
INSERT INTO quality_inspection_tests (
  inspection_id, test_name, test_type, specification, measured_value, unit, tolerance, result, notes, sequence, created_at
) VALUES
-- Tests for QC-2026-0001
((SELECT id FROM quality_inspections WHERE inspectionNumber = 'QC-2026-0001' LIMIT 1),
 'Dimensional Check', 'Physical', 'Length: 10.0 ± 0.1 cm', '10.05', 'cm', '±0.1', 'Pass', 'All measurements within tolerance', 1, NOW() - INTERVAL 5 DAY),
((SELECT id FROM quality_inspections WHERE inspectionNumber = 'QC-2026-0001' LIMIT 1),
 'Weight Verification', 'Physical', 'Weight: 5.0 ± 0.2 g', '5.1', 'g', '±0.2', 'Pass', 'Within acceptable range', 2, NOW() - INTERVAL 5 DAY),

-- Tests for QC-2026-0003
((SELECT id FROM quality_inspections WHERE inspectionNumber = 'QC-2026-0003' LIMIT 1),
 'Hardness Test', 'Mechanical', 'HRC 45-50', '47', 'HRC', NULL, 'Pass', 'Excellent hardness values', 1, NOW() - INTERVAL 3 DAY),
((SELECT id FROM quality_inspections WHERE inspectionNumber = 'QC-2026-0003' LIMIT 1),
 'Surface Finish', 'Physical', 'Ra ≤ 0.8 µm', '0.6', 'µm', NULL, 'Pass', 'Surface finish exceeds requirements', 2, NOW() - INTERVAL 3 DAY),

-- Tests for QC-2026-0010
((SELECT id FROM quality_inspections WHERE inspectionNumber = 'QC-2026-0010' LIMIT 1),
 'Diameter Check', 'Physical', 'Diameter: 2.5 ± 0.05 mm', '2.58', 'mm', '±0.05', 'Out of Tolerance', 'Some units exceed upper limit', 1, NOW() - INTERVAL 8 DAY),
((SELECT id FROM quality_inspections WHERE inspectionNumber = 'QC-2026-0010' LIMIT 1),
 'Tensile Strength', 'Mechanical', 'Min 500 MPa', '485', 'MPa', NULL, 'Fail', 'Below minimum requirement', 2, NOW() - INTERVAL 8 DAY);

-- Insert some Checklist Items for various inspections
INSERT INTO quality_inspection_checklist (
  inspection_id, checklist_item_name, checklist_item_type, requirement, result, passed, notes, sequence, created_at
) VALUES
-- Checklist for QC-2026-0001
((SELECT id FROM quality_inspections WHERE inspectionNumber = 'QC-2026-0001' LIMIT 1),
 'Packaging Integrity', 'Yes/No', 'Packaging must be intact', 'Packaging in good condition', 1, 'No damage observed', 1, NOW() - INTERVAL 5 DAY),
((SELECT id FROM quality_inspections WHERE inspectionNumber = 'QC-2026-0001' LIMIT 1),
 'Label Accuracy', 'Yes/No', 'Labels must match product', 'Labels verified', 1, 'All labels correct', 2, NOW() - INTERVAL 5 DAY),
((SELECT id FROM quality_inspections WHERE inspectionNumber = 'QC-2026-0001' LIMIT 1),
 'Visual Inspection', 'Yes/No', 'No visible defects', 'Minor cosmetic issues only', 1, 'Within acceptable limits', 3, NOW() - INTERVAL 5 DAY),

-- Checklist for QC-2026-0007
((SELECT id FROM quality_inspections WHERE inspectionNumber = 'QC-2026-0007' LIMIT 1),
 'Material Certification', 'Yes/No', 'Material cert required', 'Certificate provided but invalid', 0, 'Certificate does not match batch', 1, NOW() - INTERVAL 6 DAY),
((SELECT id FROM quality_inspections WHERE inspectionNumber = 'QC-2026-0007' LIMIT 1),
 'Dimensional Accuracy', 'Measurement', 'All dimensions within spec', 'Multiple units out of spec', 0, 'Critical dimensions failed', 2, NOW() - INTERVAL 6 DAY),
((SELECT id FROM quality_inspections WHERE inspectionNumber = 'QC-2026-0007' LIMIT 1),
 'Surface Quality', 'Yes/No', 'Surface must meet standards', 'Surface defects found', 0, 'Major surface issues', 3, NOW() - INTERVAL 6 DAY);

-- Display summary
SELECT 'Dummy Quality Inspections Inserted Successfully!' AS Status,
       COUNT(*) AS Total_Inspections
FROM quality_inspections
WHERE inspectionNumber LIKE 'QC-2026-%';

SELECT 'Non-Conformance Records Inserted:' AS Status,
       COUNT(*) AS Total_NCRs
FROM quality_non_conformances
WHERE inspection_id IN (SELECT id FROM quality_inspections WHERE inspectionNumber LIKE 'QC-2026-%');

SELECT 'Test Results Inserted:' AS Status,
       COUNT(*) AS Total_Tests
FROM quality_inspection_tests
WHERE inspection_id IN (SELECT id FROM quality_inspections WHERE inspectionNumber LIKE 'QC-2026-%');

SELECT 'Checklist Items Inserted:' AS Status,
       COUNT(*) AS Total_Checklist_Items
FROM quality_inspection_checklist
WHERE inspection_id IN (SELECT id FROM quality_inspections WHERE inspectionNumber LIKE 'QC-2026-%');

