import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";

const sanitizeTimelineValue = (value: any) => {
  if (typeof value === "undefined") return undefined;
  if (value === "" || value === null) return null;
  return value;
};

const toDateOnly = (value: unknown): string | null => {
  if (value == null || value === "") return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, "0");
    const d = String(value.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const m = String(value).trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
};

const normalizeTimelinePayload = (payload: any) => ({
  ordered_date: sanitizeTimelineValue(payload?.ordered_date ?? payload?.orderedDate),
  production_due_date: sanitizeTimelineValue(payload?.production_due_date ?? payload?.productionDueDate),
  ship_by_date: sanitizeTimelineValue(payload?.ship_by_date ?? payload?.shipByDate),
  delivery_due_date: sanitizeTimelineValue(payload?.delivery_due_date ?? payload?.deliveryDueDate),
  estimated_low_priority_date: sanitizeTimelineValue(
    payload?.estimated_low_priority_date ?? payload?.estimated_low ?? payload?.estimatedLowPriorityDate
  ),
  estimated_moderate_priority_date: sanitizeTimelineValue(
    payload?.estimated_moderate_priority_date ?? payload?.estimated_moderate ?? payload?.estimatedModeratePriorityDate
  ),
});

export function validateTimelineDates(data: {
  ordered_date?: unknown;
  production_due_date?: unknown;
  ship_by_date?: unknown;
  delivery_due_date?: unknown;
  estimated_low_priority_date?: unknown;
  estimated_moderate_priority_date?: unknown;
}): string[] {
  const errors: string[] = [];
  const ordered = toDateOnly(data.ordered_date);

  if (ordered) {
    const afterOrdered: Array<[string, unknown]> = [
      ["Production Due Date", data.production_due_date],
      ["Ship By Date", data.ship_by_date],
      ["Due Date", data.delivery_due_date],
      ["Low Priority Estimate", data.estimated_low_priority_date],
      ["Moderate Priority Estimate", data.estimated_moderate_priority_date],
    ];

    for (const [label, raw] of afterOrdered) {
      const value = toDateOnly(raw);
      if (!value) continue;
      if (value < ordered) {
        errors.push(`${label} must be on or after the Ordered Date (${ordered}).`);
      }
    }
  }

  const prod = toDateOnly(data.production_due_date);
  const ship = toDateOnly(data.ship_by_date);
  const delivery = toDateOnly(data.delivery_due_date);
  if (prod && ship && prod > ship) {
    errors.push(`Production Due Date (${prod}) must be on or before Ship By Date (${ship}).`);
  }
  if (ship && delivery && ship > delivery) {
    errors.push(`Ship By Date (${ship}) must be on or before Due Date (${delivery}).`);
  }
  if (prod && delivery && prod > delivery) {
    errors.push(`Production Due Date (${prod}) must be on or before Due Date (${delivery}).`);
  }

  const low = toDateOnly(data.estimated_low_priority_date);
  const moderate = toDateOnly(data.estimated_moderate_priority_date);
  if (low && moderate && !(low < moderate)) {
    errors.push("Low Priority Estimate must be earlier than Moderate Priority Estimate.");
  }

  return errors;
}

export const salesOrderItemTimelineController = {
  async get(req: Request, res: Response) {
    try {
      const orderId = Number(req.params.orderId);
      const itemId = Number(req.params.itemId);
      const repo = AppDataSource.getRepository(SalesOrderItem);
      const item = await repo.findOne({
        where: { id: itemId },
        relations: ["salesOrder"],
      });
      if (!item) {
        console.warn("[SO-Timeline] GET missing item", { orderId, itemId });
        return res.status(404).json({ ok: false, message: "Item not found" });
      }
      const itemOrderId = (item as any).salesOrder?.id ?? (item as any).salesOrderId;
      if (orderId && itemOrderId && Number(itemOrderId) !== orderId) {
        console.warn("[SO-Timeline] GET order/item mismatch", {
          requestedOrderId: orderId,
          itemSalesOrderId: itemOrderId,
          itemId,
          title: item.itemTitle,
        });
      }
      console.log("[SO-Timeline] GET", {
        orderId,
        itemId,
        title: item.itemTitle,
        price: item.price,
        ordered_date: item.ordered_date,
        production_due_date: item.production_due_date,
        ship_by_date: item.ship_by_date,
        delivery_due_date: item.delivery_due_date,
      });
      return res.json({
        ok: true,
        timeline: {
          ordered_date: item.ordered_date,
          production_due_date: item.production_due_date,
          ship_by_date: item.ship_by_date,
          delivery_due_date: item.delivery_due_date,
          estimated_low_priority_date: item.estimated_low_priority_date,
          estimated_moderate_priority_date: item.estimated_moderate_priority_date,
        },
      });
    } catch (err: any) {
      console.error(`[Timeline] Failed to load item timeline`, err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async upsert(req: Request, res: Response) {
    try {
      const orderId = Number(req.params.orderId);
      const itemId = Number(req.params.itemId);
      const repo = AppDataSource.getRepository(SalesOrderItem);
      const item = await repo.findOne({ where: { id: itemId } });
      if (!item) {
        console.warn("[SO-Timeline] POST missing item", { orderId, itemId });
        return res.status(404).json({ ok: false, message: "Item not found" });
      }

      const { assertSalesOrderItemTimelineEditAllowed } = await import(
        "../services/contractSalesOrderGateService"
      );
      try {
        await assertSalesOrderItemTimelineEditAllowed(itemId);
      } catch (gateErr: any) {
        return res.status(gateErr?.status || 422).json({
          ok: false,
          message: gateErr?.message || "Deliverable timeline cannot be edited for this line.",
        });
      }

      const updates = normalizeTimelinePayload(req.body || {});
      console.log("[SO-Timeline] POST", {
        orderId,
        itemId,
        title: item.itemTitle,
        updates,
        before: {
          ordered_date: item.ordered_date,
          production_due_date: item.production_due_date,
          ship_by_date: item.ship_by_date,
          delivery_due_date: item.delivery_due_date,
        },
      });
      const merged = {
        ordered_date: updates.ordered_date !== undefined ? updates.ordered_date : item.ordered_date,
        production_due_date:
          updates.production_due_date !== undefined ? updates.production_due_date : item.production_due_date,
        ship_by_date: updates.ship_by_date !== undefined ? updates.ship_by_date : item.ship_by_date,
        delivery_due_date:
          updates.delivery_due_date !== undefined ? updates.delivery_due_date : item.delivery_due_date,
        estimated_low_priority_date:
          updates.estimated_low_priority_date !== undefined
            ? updates.estimated_low_priority_date
            : item.estimated_low_priority_date,
        estimated_moderate_priority_date:
          updates.estimated_moderate_priority_date !== undefined
            ? updates.estimated_moderate_priority_date
            : item.estimated_moderate_priority_date,
      };

      const errors = validateTimelineDates(merged);
      if (errors.length > 0) {
        return res.status(400).json({ ok: false, message: errors[0], errors });
      }

      Object.entries(updates).forEach(([key, value]) => {
        if (typeof value !== "undefined") {
          (item as any)[key] = value;
        }
      });

      await repo.save(item);
      
      if (updates.production_due_date !== undefined) {
        const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
        const jobs = await jobRepo.find({ where: { item: { id: itemId } } });
        for (const job of jobs) {
           job.due_date = updates.production_due_date;
           await jobRepo.save(job);
        }
      }

      console.log(`[Timeline] Updated item ${itemId}`, updates);
      return res.json({ ok: true, message: "Timeline saved" });
    } catch (err: any) {
      console.error(`[Timeline] Failed to update item timeline`, err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },
};
