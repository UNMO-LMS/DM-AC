import { Request, Response } from "express";
import {
  createMachineWorkCategory,
  deleteMachineWorkCategory,
  listMachineWorkCategories,
  renameMachineWorkCategory,
  setMachineWorkCategory,
} from "../services/machineWorkCategoryService";

export const machineWorkCategoryController = {
  async list(_req: Request, res: Response) {
    try {
      const data = await listMachineWorkCategories();
      return res.json({ ok: true, ...data });
    } catch (err: any) {
      console.error("[MachineWorkCategory] list error", err);
      return res.status(500).json({ ok: false, message: err?.message || "Failed to load categories" });
    }
  },

  async create(req: Request, res: Response) {
    try {
      const { name } = req.body;
      const category = await createMachineWorkCategory(String(name || ""));
      return res.status(201).json({ ok: true, category });
    } catch (err: any) {
      const msg = err?.message || "Failed to create category";
      const status = msg.includes("already exists") || msg.includes("required") ? 400 : 500;
      return res.status(status).json({ ok: false, message: msg });
    }
  },

  async rename(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      const { name } = req.body;
      await renameMachineWorkCategory(id, String(name || ""));
      return res.json({ ok: true, message: "Category renamed" });
    } catch (err: any) {
      const msg = err?.message || "Failed to rename category";
      const status = msg.includes("not found") ? 404 : msg.includes("already exists") ? 400 : 500;
      return res.status(status).json({ ok: false, message: msg });
    }
  },

  async remove(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      await deleteMachineWorkCategory(id);
      return res.json({ ok: true, message: "Category deleted" });
    } catch (err: any) {
      const msg = err?.message || "Failed to delete category";
      const status = msg.includes("Cannot delete") ? 409 : msg.includes("not found") ? 404 : 500;
      return res.status(status).json({ ok: false, message: msg });
    }
  },

  async assignMachine(req: Request, res: Response) {
    try {
      const machineId = Number(req.params.machineId);
      const categoryId =
        req.body.categoryId === null || req.body.categoryId === undefined || req.body.categoryId === ""
          ? null
          : Number(req.body.categoryId);
      const result = await setMachineWorkCategory(machineId, categoryId);
      return res.json(result);
    } catch (err: any) {
      const msg = err?.message || "Failed to update machine category";
      const status = msg.includes("not found") ? 404 : 400;
      return res.status(status).json({ ok: false, message: msg });
    }
  },
};
