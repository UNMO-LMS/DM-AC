-- =====================================================
-- Quality Control Module - Database Migration
-- Migration: 001_create_quality_control_tables.sql
-- Description: Creates all tables for Quality Control module
-- Date: 2024
-- =====================================================

-- Drop tables if they exist (use with caution in production!)
-- Uncomment the following lines if you need to recreate tables
-- DROP TABLE IF EXISTS `quality_non_conformances`;
-- DROP TABLE IF EXISTS `quality_inspection_tests`;
-- DROP TABLE IF EXISTS `quality_inspection_checklist`;
-- DROP TABLE IF EXISTS `quality_inspections`;

-- =====================================================
-- Table 1: quality_inspections (Main Inspection Table)
-- =====================================================
CREATE TABLE IF NOT EXISTS `quality_inspections` (
  `id` INT(11) NOT NULL AUTO_INCREMENT,
  `inspectionNumber` VARCHAR(50) NOT NULL UNIQUE,
  `inspection_type` ENUM('Incoming', 'In-Process', 'Final', 'Outgoing') NOT NULL,
  `status` ENUM('Draft', 'Pending', 'In Progress', 'Passed', 'Failed', 'Rejected') NOT NULL DEFAULT 'Draft',
  `priority` ENUM('Low', 'Medium', 'High', 'Critical') DEFAULT 'Medium',
  `inspector_name` VARCHAR(255) NOT NULL,
  `inspected_by_user_id` INT(11) NULL,
  `inspection_date` DATETIME NOT NULL,
  `scheduled_date` DATETIME NULL,
  `completion_date` DATETIME NULL,
  
  -- Source Document Links
  `related_purchase_order_id` INT(11) NULL,
  `related_purchase_order_item_id` INT(11) NULL,
  `related_job_id` INT(11) NULL,
  `related_sales_order_id` INT(11) NULL,
  `related_sales_order_item_id` INT(11) NULL,
  `related_item_id` INT(11) NULL,
  
  -- Item Information
  `item_number` VARCHAR(255) NOT NULL,
  `item_description` TEXT NULL,
  `batch_number` VARCHAR(100) NULL,
  `lot_number` VARCHAR(100) NULL,
  `quantity_inspected` INT(11) NOT NULL DEFAULT 0,
  `quantity_passed` INT(11) NOT NULL DEFAULT 0,
  `quantity_failed` INT(11) NOT NULL DEFAULT 0,
  `sample_size` INT(11) NOT NULL DEFAULT 0,
  `sample_method` VARCHAR(100) NULL,
  
  -- Inspection Results
  `overall_result` ENUM('Pass', 'Fail', 'Conditional') NULL,
  `defect_count` INT(11) NOT NULL DEFAULT 0,
  `critical_defects` INT(11) NOT NULL DEFAULT 0,
  `major_defects` INT(11) NOT NULL DEFAULT 0,
  `minor_defects` INT(11) NOT NULL DEFAULT 0,
  
  -- Notes & Attachments
  `notes` TEXT NULL,
  `recommendations` TEXT NULL,
  `corrective_actions` TEXT NULL,
  `attachments` TEXT NULL COMMENT 'JSON array of file paths',
  
  -- Timestamps
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  PRIMARY KEY (`id`),
  UNIQUE KEY `UNQ_inspection_number` (`inspectionNumber`),
  KEY `IDX_status` (`status`),
  KEY `IDX_inspection_type` (`inspection_type`),
  KEY `IDX_inspection_date` (`inspection_date`),
  KEY `IDX_inspector` (`inspector_name`),
  KEY `IDX_item_number` (`item_number`),
  KEY `IDX_po_id` (`related_purchase_order_id`),
  KEY `IDX_job_id` (`related_job_id`),
  KEY `IDX_so_id` (`related_sales_order_id`),
  KEY `IDX_item_id` (`related_item_id`),
  KEY `IDX_inspected_by_user` (`inspected_by_user_id`),
  KEY `IDX_created_at` (`created_at`)
  
  -- Foreign Keys (commented out - add if you want referential integrity)
  -- CONSTRAINT `FK_quality_inspection_user` FOREIGN KEY (`inspected_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  -- CONSTRAINT `FK_quality_inspection_po` FOREIGN KEY (`related_purchase_order_id`) REFERENCES `purchase_orders` (`id`) ON DELETE SET NULL,
  -- CONSTRAINT `FK_quality_inspection_po_item` FOREIGN KEY (`related_purchase_order_item_id`) REFERENCES `purchase_order_items` (`id`) ON DELETE SET NULL,
  -- CONSTRAINT `FK_quality_inspection_job` FOREIGN KEY (`related_job_id`) REFERENCES `sales_order_item_jobs` (`id`) ON DELETE SET NULL,
  -- CONSTRAINT `FK_quality_inspection_so` FOREIGN KEY (`related_sales_order_id`) REFERENCES `sales_orders` (`id`) ON DELETE SET NULL,
  -- CONSTRAINT `FK_quality_inspection_so_item` FOREIGN KEY (`related_sales_order_item_id`) REFERENCES `sales_order_items` (`id`) ON DELETE SET NULL,
  -- CONSTRAINT `FK_quality_inspection_item` FOREIGN KEY (`related_item_id`) REFERENCES `items` (`id`) ON DELETE SET NULL
  
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- Table 2: quality_inspection_checklist (Checklist Items)
-- =====================================================
CREATE TABLE IF NOT EXISTS `quality_inspection_checklist` (
  `id` INT(11) NOT NULL AUTO_INCREMENT,
  `inspection_id` INT(11) NOT NULL,
  `checklist_item_name` VARCHAR(255) NOT NULL,
  `checklist_item_type` ENUM('Yes/No', 'Measurement', 'Text', 'File') NOT NULL,
  `requirement` TEXT NULL,
  `result` TEXT NULL,
  `passed` TINYINT(1) NOT NULL DEFAULT 0,
  `notes` TEXT NULL,
  `sequence` INT(11) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  
  PRIMARY KEY (`id`),
  KEY `IDX_inspection_id` (`inspection_id`),
  KEY `IDX_sequence` (`sequence`),
  
  CONSTRAINT `FK_checklist_inspection` 
    FOREIGN KEY (`inspection_id`) 
    REFERENCES `quality_inspections` (`id`) 
    ON DELETE CASCADE
    ON UPDATE CASCADE
    
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- Table 3: quality_inspection_tests (Test Results)
-- =====================================================
CREATE TABLE IF NOT EXISTS `quality_inspection_tests` (
  `id` INT(11) NOT NULL AUTO_INCREMENT,
  `inspection_id` INT(11) NOT NULL,
  `test_name` VARCHAR(255) NOT NULL,
  `test_type` VARCHAR(100) NULL,
  `specification` TEXT NULL,
  `measured_value` TEXT NULL,
  `unit` VARCHAR(50) NULL,
  `tolerance` TEXT NULL,
  `result` ENUM('Pass', 'Fail', 'Within Tolerance', 'Out of Tolerance') NULL,
  `notes` TEXT NULL,
  `sequence` INT(11) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  
  PRIMARY KEY (`id`),
  KEY `IDX_inspection_id` (`inspection_id`),
  KEY `IDX_test_name` (`test_name`),
  KEY `IDX_sequence` (`sequence`),
  
  CONSTRAINT `FK_tests_inspection` 
    FOREIGN KEY (`inspection_id`) 
    REFERENCES `quality_inspections` (`id`) 
    ON DELETE CASCADE
    ON UPDATE CASCADE
    
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- Table 4: quality_non_conformances (NCR Records)
-- =====================================================
CREATE TABLE IF NOT EXISTS `quality_non_conformances` (
  `id` INT(11) NOT NULL AUTO_INCREMENT,
  `inspection_id` INT(11) NOT NULL,
  `defect_type` ENUM('Critical', 'Major', 'Minor') NOT NULL,
  `defect_description` TEXT NOT NULL,
  `defect_location` VARCHAR(255) NULL,
  `quantity_affected` INT(11) NOT NULL DEFAULT 0,
  `root_cause` TEXT NULL,
  `corrective_action` TEXT NULL,
  `status` ENUM('Open', 'In Progress', 'Resolved', 'Closed') NOT NULL DEFAULT 'Open',
  `assigned_to` VARCHAR(255) NULL,
  `resolution_date` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  PRIMARY KEY (`id`),
  KEY `IDX_inspection_id` (`inspection_id`),
  KEY `IDX_defect_type` (`defect_type`),
  KEY `IDX_status` (`status`),
  
  CONSTRAINT `FK_ncr_inspection` 
    FOREIGN KEY (`inspection_id`) 
    REFERENCES `quality_inspections` (`id`) 
    ON DELETE CASCADE
    ON UPDATE CASCADE
    
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- Migration Complete
-- =====================================================

