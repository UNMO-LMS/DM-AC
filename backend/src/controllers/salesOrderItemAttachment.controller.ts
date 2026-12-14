import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItemAttachment } from "../entity/SalesOrderItemAttachment";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import path from "path";
import fs from "fs";
import { getUploadsRoot, resolveUploadOnDisk } from "../utils/uploadsPath";

export const salesOrderItemAttachmentController = {
  async list(req: Request, res: Response) {
    try {
      const orderId = Number(req.params.orderId);
      const itemId = Number(req.params.itemId);
      console.log(`[ItemAttachment] Listing attachments for order ${orderId} item ${itemId}`);
      const repo = AppDataSource.getRepository(SalesOrderItemAttachment);
      const list = await repo.find({
        where: {
          item: { id: itemId },
          salesOrder: { id: orderId } as any,
        },
        relations: ["item", "salesOrder"],
        order: { createdAt: "DESC" },
      });
      return res.json({ ok: true, attachments: list });
    } catch (err: any) {
      console.error("[ItemAttachment] Failed to list attachments", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async raw(req: Request, res: Response) {
    try {
      const orderId = Number(req.params.orderId);
      const itemId = Number(req.params.itemId);
      const attachmentId = Number(req.params.attachmentId);
      if (!attachmentId) {
        return res.status(400).json({ ok: false, message: "Attachment ID is required" });
      }
      const repo = AppDataSource.getRepository(SalesOrderItemAttachment);
      const attachment = await repo.findOne({
        where: {
          id: attachmentId,
          item: { id: itemId },
          salesOrder: { id: orderId } as any,
        },
      });
      if (!attachment) {
        return res.status(404).json({ ok: false, message: "Attachment not found" });
      }
      const relativePath = (attachment.filePath || "").replace(/^\/+/, "");
      const resolvedPath =
        resolveUploadOnDisk(attachment.filePath) ??
        path.join(__dirname, "..", "..", relativePath);
      if (!resolvedPath || !fs.existsSync(resolvedPath)) {
        return res.status(404).json({ ok: false, message: "File not found" });
      }
      const fullPath = resolvedPath;
      const buffer = fs.readFileSync(fullPath);
      const ext = path.extname(fullPath).toLowerCase();
      const mime =
        attachment.fileType ||
        (ext === ".pdf"
          ? "application/pdf"
          : ext === ".png"
            ? "image/png"
            : ext === ".jpg" || ext === ".jpeg"
              ? "image/jpeg"
              : ext === ".xlsx"
                ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                : ext === ".xls"
                  ? "application/vnd.ms-excel"
                  : ext === ".csv"
                    ? "text/csv"
                    : ext === ".doc"
                      ? "application/msword"
                      : ext === ".docx"
                        ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                        : "application/octet-stream");
      const fileName = attachment.fileName || path.basename(fullPath);
      const inline =
        req.query.inline === "1" ||
        req.query.inline === "true" ||
        String(req.query.mode || "") === "inline";
      const download =
        req.query.download === "1" ||
        req.query.download === "true" ||
        String(req.query.mode || "") === "download";

      if (inline || download) {
        res.setHeader("Content-Type", mime);
        res.setHeader(
          "Content-Disposition",
          `${download ? "attachment" : "inline"}; filename="${fileName}"`
        );
        return res.send(buffer);
      }

      const data = buffer.toString("base64");
      return res.json({
        ok: true,
        data,
        mime,
        fileName: attachment.fileName || null,
      });
    } catch (err: any) {
      console.error("[ItemAttachment] Raw fetch failed", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async upload(req: Request, res: Response) {
    try {
      const orderId = Number(req.params.orderId);
      const itemId = Number(req.params.itemId);
      const file = (req as any).file as Express.Multer.File | undefined;

      if (!file) {
        return res.status(400).json({ ok: false, message: "File is required" });
      }

      const item = await AppDataSource.getRepository(SalesOrderItem).findOne({ where: { id: itemId } });
      if (!item) return res.status(404).json({ ok: false, message: "Item not found" });

      const relFromUploads = path.relative(getUploadsRoot(), file.path).replace(/\\/g, "/");
      const filePath =
        relFromUploads && !relFromUploads.startsWith("..")
          ? `/uploads/${relFromUploads.replace(/^\/+/, "")}`
          : `/uploads/sales-orders/order-${orderId}/item-${itemId}/${file.filename}`;

      const repo = AppDataSource.getRepository(SalesOrderItemAttachment);
      const a = repo.create({
        salesOrder: { id: orderId } as any,
        item: { id: itemId } as any,
        fileName: file.originalname,
        filePath,
        fileType: file.mimetype,
        uploadedBy: (req as any).user?.fullName || "system",
      });
      console.log(`[ItemAttachment] Uploading file ${file.originalname} for order ${orderId} item ${itemId}`);
      await repo.save(a);
      item.subcontract_document = a.filePath;
      await AppDataSource.getRepository(SalesOrderItem).save(item);
      return res.json({ ok: true, attachment: a });
    } catch (err: any) {
      console.error("[ItemAttachment] Upload failed", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async remove(req: Request, res: Response) {
    try {
      const id = Number(req.params.attachmentId);
      console.log(`[ItemAttachment] Removing attachment ${id}`);
      await AppDataSource.getRepository(SalesOrderItemAttachment).delete(id);
      return res.json({ ok: true, message: "Attachment deleted" });
    } catch (err: any) {
      console.error("[ItemAttachment] Remove failed", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },
};

