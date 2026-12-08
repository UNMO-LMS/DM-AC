import { Request, Response } from "express";
import {
  createStockJob,
  searchStockAssemblyComponents,
  stockJobCostPreview,
} from "../services/stockJobService";

export const stockJobController = {
  async searchAssemblies(req: Request, res: Response) {
    try {
      const q = String(req.query.q ?? req.query.search ?? "").trim();
      const items = await searchStockAssemblyComponents(q);
      return res.json({ ok: true, items });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err?.message || "Search failed" });
    }
  },

  async costPreview(req: Request, res: Response) {
    try {
      const catalogItemId = Number(req.query.catalogItemId ?? req.query.catalog_item_id);
      const quantity = Number(req.query.quantity ?? req.query.qty ?? 1);
      if (!Number.isFinite(catalogItemId) || catalogItemId <= 0) {
        return res.status(400).json({ ok: false, message: "catalogItemId is required" });
      }
      const preview = await stockJobCostPreview(catalogItemId, quantity);
      return res.json({ ok: true, ...preview });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err?.message || "Cost preview failed" });
    }
  },

  async create(req: Request, res: Response) {
    try {
      const catalogItemId = Number(req.body?.catalogItemId ?? req.body?.catalog_item_id);
      const quantity = Number(req.body?.quantity ?? req.body?.qty ?? 1);
      if (!Number.isFinite(catalogItemId) || catalogItemId <= 0) {
        return res.status(400).json({ ok: false, message: "catalogItemId is required" });
      }
      const job = await createStockJob(catalogItemId, quantity);
      return res.json({
        ok: true,
        job: {
          id: job.id,
          job_number: job.job_number,
          job_origin: job.jobOrigin,
          catalog_item_id: job.catalogItemId,
          ordered_qty: job.ordered_qty,
          status: job.status,
        },
      });
    } catch (err: any) {
      const status = err?.status || 400;
      return res.status(status).json({
        ok: false,
        code: err?.code,
        message: err?.message || "Failed to create stock job",
      });
    }
  },
};