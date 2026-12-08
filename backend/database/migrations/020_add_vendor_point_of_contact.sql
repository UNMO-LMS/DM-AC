-- Add pointOfContact column to vendors table
ALTER TABLE vendors
	ADD COLUMN pointOfContact VARCHAR(150) NULL AFTER vendorName;
