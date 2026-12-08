import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";

export const purchaseItemController = {
  async add(req: Request, res: Response) {
    try {
      const repo = AppDataSource.getRepository(PurchaseOrderItem);
      const i = repo.create({
        poId: req.body.po_id,
        itemNumber: req.body.item_number,
        itemDescription: req.body.item_description,
        unitPrice: Number(req.body.unit_price || 0),
        orderQuantity: Number(req.body.order_quantity || 0),
        pieces: Number(req.body.pieces || 0),
        subtotal: Number(req.body.subtotal || (Number(req.body.order_quantity||0)*Number(req.body.unit_price||0))),
        accountingCode: req.body.accounting_code || null,
        itemNotes: req.body.item_notes || null,
        expectedReceiveDate: req.body.expected_receive_date || null,
        parentItemId: req.body.parent_item_id || null,
      });
      await repo.save(i);
      return res.json({ success: true, message: "Item added", data: i });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  async delete(req: Request, res: Response) {
    try {
      const repo = AppDataSource.getRepository(PurchaseOrderItem);
      await repo.delete(req.params.id);
      return res.json({ success: true, message: "Item deleted" });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  },
};

