import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { Notification } from "../entity/Notification";
import { User } from "../entity/User";

/** Types a pure machinist is allowed to see (own job/ops work + personal leave). */
const MACHINIST_OWN_TYPES = [
  "job_status_change",
  "next_task_ready",
  "job_ready",
  "job_handoff",
  "machine_transfer",
  "job_assigned",
  "routing_assignment",
  "operation_finished",
  "job_leave_reroute",
  "first_off_approved",
  "first_off_rejected",
  "first_off_requested",
  "tool_breakage_halt",
  "tool_breakage_continue",
  "tool_block_resolved",
  "free_issue_material_destroyed",
  "free_issue_replacement_allocated",
  "machine_chat",
  "machine_maintenance",
  "maintenance_scheduled",
  "leave",
  "break_time",
] as const;

function computeNotificationUrl(
  n: Notification,
  role?: string | null
): string | null {
  const meta: any = n.meta || {};
  const isMachinist = role === "machinist";

  const normalize = (url: string) =>
    url
      .trim()
      // Older notifications used non-existent dashboard view keys. Self-heal existing DB entries.
      .replace("view=quotations/create-quotation", "view=create-quotation")
      .replace("view=sales-orders/create-sales-order", "view=create-sales-order")
      .replace("view=items/add-item", "view=item-detail")
      .replace("view=contracts/add-new-contract", "view=add-new-contract")
      .replace("view=customers/add-new-customer", "view=add-customer")
      .replace("view=quality/inspection", "view=quality-control/inspection-details");

  const toMachinistUrl = (): string | null => {
    if (meta.assignmentId) {
      return `/machinist-portal/operations/${encodeURIComponent(String(meta.assignmentId))}`;
    }
    if (meta.roomId) {
      return `/machinist-portal/chat`;
    }
    if (n.type === "leave" || meta.absenceId != null) {
      return `/machinist-portal/calendar`;
    }
    if (n.type === "break_time") {
      return `/machinist-portal/profile`;
    }
    return `/machinist-portal/dashboard`;
  };

  const direct = meta.url || meta.href || meta.link || meta.actionUrl;
  if (typeof direct === "string" && direct.trim()) {
    const raw = direct.trim();
    if (isMachinist) {
      if (raw.includes("machinist-portal")) {
        return raw.startsWith("/") ? raw : `/${raw}`;
      }
      // Admin dashboard / edit-job links are forbidden for machinists.
      return toMachinistUrl();
    }
    // Admins/directors: skip machinist-portal deep links; use admin fallbacks below.
    if (!raw.includes("machinist-portal")) {
      if (raw.startsWith("/")) return raw;
      return normalize(raw);
    }
  }

  if (isMachinist) {
    return toMachinistUrl();
  }

  const isDeleted = meta.action === "deleted" || Boolean(n.message && /\bdeleted\b/i.test(n.message));

  if (meta.entityType && meta.entityId) {
    const et = String(meta.entityType);
    const eid = encodeURIComponent(String(meta.entityId));
    if (et === "quotation") return isDeleted ? "/app/quotations" : `/app/quotations/edit/${eid}`;
    if (et === "customer") return isDeleted ? "/app/customers" : `/app/customers/edit/${eid}`;
    if (et === "sales_order") return isDeleted ? "/app/sales-orders" : `/app/sales-orders/edit/${eid}`;
    if (et === "purchase_order") return isDeleted ? "/app/purchase-orders" : `/app/purchase-orders/edit/${eid}`;
  }

  // Common entity-based fallbacks (admin / director / staff)
  if (meta.jobId) {
    return isDeleted ? "/app/jobs" : `/app/jobs/edit/${encodeURIComponent(String(meta.jobId))}`;
  }
  const purchaseOrderId = meta.purchaseOrderId ?? meta.poId;
  if (purchaseOrderId) {
    return isDeleted ? "/app/purchase-orders" : `/app/purchase-orders/edit/${encodeURIComponent(String(purchaseOrderId))}`;
  }
  if (meta.salesOrderId) {
    const soId = encodeURIComponent(String(meta.salesOrderId));
    const despatchNoteId = meta.despatchNoteId != null ? Number(meta.despatchNoteId) : null;
    const openDespatchNote =
      meta.openDespatchNote === true ||
      meta.action === "dispatch_note_created" ||
      n.type === "despatch_note" ||
      n.type === "dispatch_note";
    if (!isDeleted && openDespatchNote && despatchNoteId != null && Number.isFinite(despatchNoteId) && despatchNoteId > 0) {
      return `/app/sales-orders/edit/${soId}?openDespatchNote=${encodeURIComponent(String(despatchNoteId))}`;
    }
    const invoiceId = meta.invoiceId != null ? Number(meta.invoiceId) : null;
    const openInvoice =
      meta.openInvoice === true ||
      meta.action === "invoice_raised" ||
      (invoiceId != null && Number.isFinite(invoiceId) && invoiceId > 0);
    if (!isDeleted && openInvoice && invoiceId != null && Number.isFinite(invoiceId) && invoiceId > 0) {
      return `/app/sales-orders/edit/${soId}?openInvoice=${encodeURIComponent(String(invoiceId))}`;
    }
    return isDeleted ? "/app/sales-orders" : `/app/sales-orders/edit/${soId}`;
  }
  if (meta.quotationId) {
    return isDeleted ? "/app/quotations" : `/app/quotations/edit/${encodeURIComponent(String(meta.quotationId))}`;
  }
  if (meta.itemId) {
    return isDeleted ? "/app/items" : `/app/items/view/${encodeURIComponent(String(meta.itemId))}`;
  }
  if (meta.contractId) {
    return isDeleted ? "/app/contracts" : `/app/contracts/view/${encodeURIComponent(String(meta.contractId))}`;
  }
  if (meta.customerId) {
    return isDeleted ? "/app/customers" : `/app/customers/edit/${encodeURIComponent(String(meta.customerId))}`;
  }
  if (meta.inspectionId) {
    return isDeleted ? "/app/quality-control" : `/app/quality-control/view/${encodeURIComponent(String(meta.inspectionId))}`;
  }
  if (meta.assignmentId) {
    return `/app/scheduling`;
  }
  if (meta.roomId) {
    return `/app/chat`;
  }

  const vendorId = meta.vendorId != null ? Number(meta.vendorId) : null;
  if (vendorId != null && Number.isFinite(vendorId) && vendorId > 0) {
    if (n.type === "vendor_nda" && meta.action === "nda_submitted") {
      return `/app/vendors/edit/${vendorId}/nda-review`;
    }
    return `/app/vendors/edit/${vendorId}`;
  }

  return null;
}

async function resolveViewerRole(userId: number): Promise<string | null> {
  const user = await AppDataSource.getRepository(User).findOne({
    where: { id: userId },
    select: ["id", "role"],
  });
  return user?.role ?? null;
}

function mapNotification(n: Notification, role?: string | null) {
  return {
    id: n.id,
    message: n.message,
    type: n.type,
    icon: n.icon,
    isRead: n.isRead === 1,
    createdAt: n.createdAt,
    meta: n.meta || null,
    actionUrl: computeNotificationUrl(n, role),
  };
}

export const NotificationController = {
  /** Job-related notification types (for machinist portal jobOnly query) */
  JOB_TYPES: [
    "job_status_change",
    "next_task_ready",
    "operations_ready",
    "job_ready",
    "job",
    "job_handoff",
    "machine_transfer",
    "job_assigned",
    "routing_assignment",
    "operation_finished",
    "job_leave_reroute",
  ] as const,

  MACHINIST_OWN_TYPES,

  async list(req: Request, res: Response) {
    try {
      const userId = (req as any).userId;
      if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

      const role = await resolveViewerRole(userId);
      const isMachinist = role === "machinist";
      const jobOnly = req.query.jobOnly === "1" || req.query.jobOnly === "true";
      const repo = AppDataSource.getRepository(Notification);
      const limitParam = req.query.limit ? Number(req.query.limit) : null;
      const limit = limitParam && !isNaN(limitParam) ? Math.min(2000, Math.max(1, limitParam)) : 500;

      let qb = repo
        .createQueryBuilder("n")
        .where("n.userId = :userId", { userId })
        .orderBy("n.createdAt", "DESC")
        .take(limit);

      if (isMachinist) {
        // Pure machinists only see their own job/ops notifications — never admin broadcasts.
        qb = qb.andWhere("n.type IN (:...types)", {
          types: [...MACHINIST_OWN_TYPES],
        });
      } else if (jobOnly) {
        qb = qb.andWhere("n.type IN (:...types)", {
          types: [...NotificationController.JOB_TYPES],
        });
      }

      const notifications = await qb.getMany();

      let unreadCount: number;
      if (isMachinist) {
        unreadCount = await repo
          .createQueryBuilder("n")
          .where("n.userId = :userId", { userId })
          .andWhere("n.isRead = 0")
          .andWhere("n.type IN (:...types)", { types: [...MACHINIST_OWN_TYPES] })
          .getCount();
      } else {
        unreadCount = await repo.count({
          where: { userId, isRead: 0 },
        });
      }

      return res.json({
        ok: true,
        unreadCount,
        notifications: notifications.map((n) => mapNotification(n, role)),
      });
    } catch (err: any) {
      console.error("Notification list error:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async unread(req: Request, res: Response) {
    try {
      const userId = (req as any).userId;
      if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

      const role = await resolveViewerRole(userId);
      const isMachinist = role === "machinist";
      const jobOnly = req.query.jobOnly === "1" || req.query.jobOnly === "true";
      const repo = AppDataSource.getRepository(Notification);
      const qb = repo
        .createQueryBuilder("n")
        .where("n.userId = :userId", { userId })
        .andWhere("n.isRead = 0");

      if (isMachinist) {
        qb.andWhere("n.type IN (:...types)", {
          types: [...MACHINIST_OWN_TYPES],
        });
      } else if (jobOnly) {
        qb.andWhere("n.type IN (:...types)", {
          types: [...NotificationController.JOB_TYPES],
        });
      }

      const notifications = await qb
        .orderBy("n.createdAt", "DESC")
        .take(50)
        .getMany();

      return res.json({
        ok: true,
        notifications: notifications.map((n) => mapNotification(n, role)),
        unreadCount: notifications.length,
      });
    } catch (err: any) {
      console.error("Notification unread error:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async markRead(req: Request, res: Response) {
    try {
      const userId = (req as any).userId;
      if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

      const { ids, all } = req.body || {};
      const repo = AppDataSource.getRepository(Notification);

      if (all) {
        await repo
          .createQueryBuilder()
          .update(Notification)
          .set({ isRead: 1 })
          .where("userId = :userId", { userId })
          .execute();
      } else if (Array.isArray(ids) && ids.length) {
        await repo
          .createQueryBuilder()
          .update(Notification)
          .set({ isRead: 1 })
          .where("userId = :userId", { userId })
          .andWhere("id IN (:...ids)", { ids })
          .execute();
      }

      return res.json({ ok: true });
    } catch (err: any) {
      console.error("Notification markRead error:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },

  async markAllRead(req: Request, res: Response) {
    try {
      const userId = (req as any).userId;
      if (!userId) return res.status(401).json({ ok: false, message: "Unauthorized" });

      const role = await resolveViewerRole(userId);
      const isMachinist = role === "machinist";
      const jobOnly = req.body?.jobOnly === true || req.body?.jobOnly === "true";
      const repo = AppDataSource.getRepository(Notification);
      const qb = repo
        .createQueryBuilder()
        .update(Notification)
        .set({ isRead: 1 })
        .where("userId = :userId", { userId });

      if (isMachinist) {
        qb.andWhere("type IN (:...types)", {
          types: [...MACHINIST_OWN_TYPES],
        });
      } else if (jobOnly) {
        qb.andWhere("type IN (:...types)", {
          types: [...NotificationController.JOB_TYPES],
        });
      }

      await qb.execute();

      return res.json({ ok: true });
    } catch (err: any) {
      console.error("Notification markAllRead error:", err);
      return res.status(500).json({ ok: false, message: err.message });
    }
  },
};
