-- Add attachments column to customers table
ALTER TABLE customers
  ADD COLUMN attachments TEXT NULL AFTER notes;
