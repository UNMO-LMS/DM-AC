-- Add missing quotation fields for RFQ Number and Priority
ALTER TABLE quotations
  ADD COLUMN customer_po VARCHAR(255) NULL,
  ADD COLUMN priority VARCHAR(50) NULL;
