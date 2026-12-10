import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { Item } from "../entity/Item";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { JobComponentAvailabilityService } from "../services/jobComponentAvailabilityService";
import {
  ensureLegacyMigrated,
  listCadModelsForItem,
  serializeCadModel,
} from "../services/cadModelService";

export const getJobCadModels = async (req: Request, res: Response) => {
  try {
    const jobId = Number(req.params.jobId);
    if (Number.isNaN(jobId)) {
      return res.status(400).json({ ok: false, message: "Invalid job id" });
    }

    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    const job = await jobRepo.findOne({
      where: { id: jobId },
      relations: ["item"],
    });
    if (!job) return res.status(404).json({ ok: false, message: "Job not found" });

    let catalogItemId: number | null = job.item?.itemId || null;
    if (!catalogItemId && job.item?.itemTitle) {
      const match = await AppDataSource.getRepository(Item).findOne({
        where: { itemName: job.item.itemTitle },
      });
      catalogItemId = match?.id ?? null;
    }

    const itemIds = new Set<number>();
    const itemMeta = new Map<number, { itemName: string; itemCode: string; quantity: number | null }>();

    if (catalogItemId) {
      itemIds.add(catalogItemId);
      const cat = await AppDataSource.getRepository(Item).findOne({ where: { id: catalogItemId } });
      itemMeta.set(catalogItemId, {
        itemName: cat?.itemName || job.item?.itemTitle || "Finished good",
        itemCode: cat?.itemId || `ITEM-${catalogItemId}`,
        quantity: Number(job.ordered_qty || job.item?.quantity || 0) || null,
      });
    }

    try {
      const availability = await JobComponentAvailabilityService.checkComponentAvailability(jobId);
      for (const comp of availability.components || []) {
        const cid = comp.componentItemId;
        if (!cid) continue;
        itemIds.add(cid);
        if (!itemMeta.has(cid)) {
          const compItem = await AppDataSource.getRepository(Item).findOne({ where: { id: cid } });
          itemMeta.set(cid, {
            itemName: comp.componentItemName || compItem?.itemName || `Component ${cid}`,
            itemCode: compItem?.itemId || `ITEM-${cid}`,
            quantity: comp.requiredQuantity != null ? Number(comp.requiredQuantity) : null,
          });
        }
      }
    } catch (err) {
      console.warn("[JobCad] component availability failed:", err);
    }

    const items: any[] = [];
    for (const itemId of itemIds) {
      await ensureLegacyMigrated(itemId);
      const models = await listCadModelsForItem(itemId);
      if (!models.length) continue;
      const meta = itemMeta.get(itemId);
      const catItem = meta ? null : await AppDataSource.getRepository(Item).findOne({ where: { id: itemId } });
      items.push({
        itemId,
        itemName: meta?.itemName || catItem?.itemName || `Item ${itemId}`,
        itemCode: meta?.itemCode || catItem?.itemId || `ITEM-${itemId}`,
        quantity: meta?.quantity ?? null,
        isFinishedGood: catalogItemId === itemId,
        cadModels: models.map((m) => serializeCadModel(m, itemId)),
      });
    }

    items.sort((a, b) => {
      if (a.isFinishedGood && !b.isFinishedGood) return -1;
      if (!a.isFinishedGood && b.isFinishedGood) return 1;
      return a.itemName.localeCompare(b.itemName);
    });

    return res.json({
      ok: true,
      jobId,
      readOnly: true,
      items,
    });
  } catch (err: any) {
    console.error("getJobCadModels:", err);
    return res.status(500).json({ ok: false, message: "Failed to load job CAD models" });
  }
};
