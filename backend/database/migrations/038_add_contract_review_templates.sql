CREATE TABLE IF NOT EXISTS `contract_review_templates` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `version` INT NOT NULL,
  `schema_json` JSON NOT NULL,
  `is_active` BOOLEAN DEFAULT FALSE,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(255)
);

ALTER TABLE `contracts`
ADD COLUMN `cr_template_version_id` INT NULL DEFAULT NULL,
ADD COLUMN `commercial_dynamic_responses` JSON NULL DEFAULT NULL,
ADD COLUMN `production_dynamic_responses` JSON NULL DEFAULT NULL,
ADD COLUMN `quality_dynamic_responses` JSON NULL DEFAULT NULL,
ADD COLUMN `supply_chain_dynamic_responses` JSON NULL DEFAULT NULL;
