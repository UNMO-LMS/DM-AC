-- Allow multiple GRNs per Purchase Order (remove unique constraint on po_id)
-- Run on live if not using TypeORM migrations.
-- Must drop FK first, then index, then add non-unique index, then re-add FK.
ALTER TABLE goods_receipts DROP FOREIGN KEY FK_f03f68a6a9c40e2ff70c9399884;
DROP INDEX IDX_f03f68a6a9c40e2ff70c939988 ON goods_receipts;
CREATE INDEX IDX_goods_receipts_po_id ON goods_receipts (po_id);
ALTER TABLE goods_receipts ADD CONSTRAINT FK_f03f68a6a9c40e2ff70c9399884 FOREIGN KEY (po_id) REFERENCES purchase_orders(id) ON DELETE CASCADE ON UPDATE NO ACTION;
