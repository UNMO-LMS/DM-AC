-- Add attachments column to vendors table
ALTER TABLE vendors
  ADD COLUMN attachments TEXT NULL AFTER speciality;
