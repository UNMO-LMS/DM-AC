import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { PurchaseAttachment } from "../entity/PurchaseAttachment";

export const purchaseAttachmentController = {
  async upload(req: Request, res: Response) {
    try {
      const repo = AppDataSource.getRepository(PurchaseAttachment);
      const a = repo.create({
        poId: req.body.po_id,
        fileName: req.body.file_name,
        fileSize: req.body.file_size || null,
        uploadedByUserId: req.body.uploaded_by_user_id,
        filePath: req.body.file_path,
      });
      await repo.save(a);
      return res.json({ success: true, message: "Attachment uploaded", data: a });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  async delete(req: Request, res: Response) {
    try {
      await AppDataSource.getRepository(PurchaseAttachment).delete(req.params.id);
      return res.json({ success: true, message: "Attachment deleted" });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  },
};

