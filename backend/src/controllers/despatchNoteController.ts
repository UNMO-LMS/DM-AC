import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { DespatchNote } from "../entity/DespatchNote";
import { DespatchNoteHistory } from "../entity/DespatchNoteHistory";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { logRecordHistory, resolveActorName } from "../services/recordHistoryService";
import { generateDespatchNotePDF, DespatchNotePdfData } from "../utils/pdfGenerator";
import { resolveSalesOrderCustomerPo } from "../services/salesOrderPoResolver";
import {
  getDespatchNoteItemsSnapshot,
  listDespatchNotesForOrder,
  resolveDespatchNoteForOrder,
} from "../services/salesOrderShipmentService";
import { formatProductionJobRef } from "../utils/operationJobDisplay";

function normalizeDespatchRevisionNo(raw: unknown): string {
  const str = String(raw ?? "").trim();
  if (!str) return "01";
  if (/^\d+$/.test(str)) return String(Math.max(1, parseInt(str, 10))).padStart(2, "0");
  return str;
}

async function assertDespatchRevisionNotReused(params: {
  salesOrderId: number;
  despatchNoteId: number;
  nextRev: string;
  currentRev: string;
}): Promise<void> {
  const { salesOrderId, despatchNoteId, nextRev, currentRev } = params;
  if (nextRev === currentRev) return;

  const dnRepo = AppDataSource.getRepository(DespatchNote);
  const historyRepo = AppDataSource.getRepository(DespatchNoteHistory);

  const siblings = await dnRepo.find({ where: { salesOrderId } });
  for (const sibling of siblings) {
    if (sibling.id === despatchNoteId) continue;
    const siblingRev = normalizeDespatchRevisionNo(sibling.revisionNo || sibling.version || "01");
    if (siblingRev === nextRev) {
      throw new Error(
        `Revision ${nextRev} is already used on another dispatch note for this sales order.`
      );
    }
  }

  const historyRows = await historyRepo.find({ where: { despatchNoteId } });
  const used = new Set<string>();
  used.add(currentRev);
  for (const row of historyRows) {
    used.add(normalizeDespatchRevisionNo(row.revisionNo || row.version || "01"));
  }

  if (used.has(nextRev)) {
    throw new Error(
      `Revision ${nextRev} was already used on this dispatch note. Enter a new revision number.`
    );
  }
}

function formatSoDespatchNumber(soNumber: string): string {
  const clean = String(soNumber || "").trim();
  if (!clean) return `DN-${Date.now()}`;
  if (/^DN[-#\s]*/i.test(clean)) return clean.toUpperCase();
  return `DN-${clean.toUpperCase()}`;
}

async function buildItemsPayloadFromSalesOrder(order: SalesOrder) {
  const itemIds = (order.items || []).map((it) => it.id).filter(Boolean);
  const jobNumByItem = new Map<number, string>();

  if (itemIds.length > 0) {
    try {
      const jobs = await AppDataSource.getRepository(SalesOrderItemJob)
        .createQueryBuilder("j")
        .leftJoinAndSelect("j.item", "item")
        .where("j.sales_order_item_id IN (:...itemIds)", { itemIds })
        .orderBy("j.id", "DESC")
        .getMany();

      const jobsByItem = new Map<number, typeof jobs>();
      for (const j of jobs) {
        const itemId = j.item?.id;
        if (!itemId) continue;
        const list = jobsByItem.get(itemId) || [];
        list.push(j);
        jobsByItem.set(itemId, list);
      }

      for (const [itemId, list] of jobsByItem) {
        const production = list.find((j) => j.parentJobId == null && j.job_type === "Production");
        const main =
          production ||
          list.find(
            (j) =>
              j.parentJobId == null &&
              j.job_type === "Scheduling" &&
              !String(j.job_notes || "").includes("Operation:")
          );
        if (main?.id) {
          const ref = formatProductionJobRef({ id: main.id, jobNumber: main.job_number });
          if (ref && ref !== "?") jobNumByItem.set(itemId, ref);
        }
      }
    } catch {
      // fallback if table query fails
    }
  }

  return (order.items || []).map((it, idx) => {
    const batchRef = (it.id && jobNumByItem.get(it.id)) || "N/A";

    return {
      itemNumber: idx + 1,
      productCode: it.itemTitle || (it as any).item_title || "Item",
      description: it.itemSubtitle || (it as any).item_subtitle || "",
      poLine: (it as any).po_line || (it as any).poLine || (it as any).customerPoLine || idx + 1,
      batchRef,
      quantity: Number(it.quantity || 0),
      unit: (it as any).unit || "Pcs",
    };
  });
}

export const getDespatchNote = async (req: Request, res: Response) => {
  try {
    const salesOrderId = Number(req.params.id);
    if (!salesOrderId || isNaN(salesOrderId)) {
      return res.status(400).json({ ok: false, message: "Valid sales order ID is required" });
    }

    const soRepo = AppDataSource.getRepository(SalesOrder);
    const order = await soRepo.findOne({
      where: { id: salesOrderId },
      relations: ["items", "customer"],
    });

    if (!order) {
      return res.status(404).json({ ok: false, message: "Sales order not found" });
    }

    const despatchNoteIdParam = req.query.despatchNoteId ? Number(req.query.despatchNoteId) : null;
    const listAll = String(req.query.list || "").toLowerCase() === "1";
    if (listAll) {
      const despatchNotes = await listDespatchNotesForOrder(salesOrderId);
      return res.json({ ok: true, despatchNotes });
    }

    const existing = await resolveDespatchNoteForOrder(salesOrderId, despatchNoteIdParam);
    const items = existing
      ? await getDespatchNoteItemsSnapshot(existing.id)
      : await buildItemsPayloadFromSalesOrder(order);

    if (existing) {
      return res.json({
        ok: true,
        despatchNote: {
          ...existing,
          items,
        },
      });
    }

    // Default pre-populated draft
    const defaultData = {
      salesOrderId: order.id,
      despatchNumber: formatSoDespatchNumber(order.sales_order_number),
      customerName: order.customer?.customerName || order.customer_name || "",
      customerPo: order.customer_po || "",
      salesOrderNumber: order.sales_order_number || "",
      shippingAddress:
        order.customer_address ||
        order.customer?.shippingAddress ||
        order.customer?.billingAddress ||
        "",
      packageLength: "",
      packageWidth: "",
      packageHeight: "",
      packageWeight: "",
      boxDimensionsText: "",
      notes: order.customer_notes || "",
      version: 1,
      revisionNo: "01",
      items,
      isDraft: true,
    };

    return res.json({
      ok: true,
      despatchNote: defaultData,
    });
  } catch (err: any) {
    console.error("[getDespatchNote] Error:", err);
    return res.status(500).json({ ok: false, message: err?.message || "Failed to fetch dispatch note" });
  }
};

export const saveDespatchNote = async (req: Request, res: Response) => {
  try {
    const salesOrderId = Number(req.params.id);
    if (!salesOrderId || isNaN(salesOrderId)) {
      return res.status(400).json({ ok: false, message: "Valid sales order ID is required" });
    }

    const soRepo = AppDataSource.getRepository(SalesOrder);
    const order = await soRepo.findOne({
      where: { id: salesOrderId },
      relations: ["items", "customer"],
    });

    if (!order) {
      return res.status(404).json({ ok: false, message: "Sales order not found" });
    }

    const {
      despatchNoteId,
      despatchNumber,
      customerName,
      customerPo,
      shippingAddress,
      packageLength,
      packageWidth,
      packageHeight,
      packageWeight,
      boxDimensionsText,
      notes,
      revisionNo,
    } = req.body;

    const userId = (req as any).userId ? Number((req as any).userId) : null;
    const actorName = await resolveActorName(userId, (req as any).userName || "System User");

    const dnRepo = AppDataSource.getRepository(DespatchNote);
    const historyRepo = AppDataSource.getRepository(DespatchNoteHistory);

    let existing: DespatchNote | null = null;
    if (despatchNoteId) {
      existing = await dnRepo.findOne({ where: { id: Number(despatchNoteId), salesOrderId } });
    } else {
      const notesForOrder = await listDespatchNotesForOrder(salesOrderId);
      existing = notesForOrder.length ? notesForOrder[notesForOrder.length - 1] : null;
    }

    if (!existing) {
      return res.status(400).json({
        ok: false,
        message:
          "No dispatch note exists yet. Record a shipment (full or partial) to create a dispatch note and deduct warehouse stock.",
      });
    }

    const items = await getDespatchNoteItemsSnapshot(existing.id);

    let currentVersion = 1;
    let changeSummary = "Created Dispatch Note";

    if (existing) {
      const changes: string[] = [];

      const normOldBox = (existing.boxDimensionsText || "").trim();
      const normNewBox = (boxDimensionsText || "").trim();
      if (normOldBox !== normNewBox) {
        changes.push(`Box dimensions: "${normNewBox}"`);
      }

      const normOldNotes = (existing.notes || "").trim();
      const normNewNotes = (notes || "").trim();
      if (normOldNotes !== normNewNotes) {
        changes.push("Updated custom notes");
      }

      const normOldAddr = (existing.shippingAddress || "").trim();
      const normNewAddr = (shippingAddress || "").trim();
      if (shippingAddress !== undefined && normOldAddr !== normNewAddr) {
        changes.push("Updated shipping address");
      }

      const normOldPo = (existing.customerPo || "").trim();
      const normNewPo = (customerPo || "").trim();
      if (customerPo !== undefined && normOldPo !== normNewPo) {
        changes.push(`Updated PO: "${normNewPo}"`);
      }

      const normalizeRev = normalizeDespatchRevisionNo;
      if (revisionNo !== undefined) {
        const normOldRev = normalizeRev(existing.revisionNo || existing.version || "01");
        const normNewRev = normalizeRev(revisionNo);
        if (normOldRev !== normNewRev) {
          await assertDespatchRevisionNotReused({
            salesOrderId,
            despatchNoteId: existing.id,
            nextRev: normNewRev,
            currentRev: normOldRev,
          });
          changes.push(`Updated revision: "${normNewRev}"`);
        }
      }

      const normOldL = (existing.packageLength || "").trim();
      const normNewL = (packageLength || "").trim();
      const normOldW = (existing.packageWidth || "").trim();
      const normNewW = (packageWidth || "").trim();
      const normOldH = (existing.packageHeight || "").trim();
      const normNewH = (packageHeight || "").trim();
      const normOldWt = (existing.packageWeight || "").trim();
      const normNewWt = (packageWeight || "").trim();

      if (normOldL !== normNewL || normOldW !== normNewW || normOldH !== normNewH || normOldWt !== normNewWt) {
        if (!changes.some(c => c.startsWith("Box dimensions"))) {
          changes.push("Updated package dimensions");
        }
      }

      if (changes.length === 0) {
        // No changes made! Return existing without bumping version or creating duplicate history
        return res.json({
          ok: true,
          message: "No changes detected. Dispatch note is already up to date.",
          despatchNote: {
            ...existing,
            items,
          },
        });
      }

      currentVersion = (existing.version || 1) + 1;
      changeSummary = changes.join("; ");

      existing.despatchNumber = despatchNumber || existing.despatchNumber || formatSoDespatchNumber(order.sales_order_number);
      existing.customerName = customerName ?? existing.customerName;
      existing.customerPo = customerPo ?? existing.customerPo;
      existing.shippingAddress = shippingAddress ?? existing.shippingAddress;
      existing.packageLength = packageLength ?? existing.packageLength;
      existing.packageWidth = packageWidth ?? existing.packageWidth;
      existing.packageHeight = packageHeight ?? existing.packageHeight;
      existing.packageWeight = packageWeight ?? existing.packageWeight;
      existing.boxDimensionsText = boxDimensionsText ?? existing.boxDimensionsText;
      existing.notes = notes ?? existing.notes;
      if (revisionNo !== undefined) {
        existing.revisionNo = normalizeDespatchRevisionNo(revisionNo);
      } else if (!existing.revisionNo) {
        existing.revisionNo = String(existing.version || 1).padStart(2, "0");
      }
      existing.version = currentVersion;
      existing.updatedByUserId = userId;
      existing.updatedByName = actorName;

      await dnRepo.save(existing);
    }

    // Save history audit snapshot
    const historyEntry = historyRepo.create({
      despatchNoteId: existing.id,
      salesOrderId: order.id,
      version: currentVersion,
      revisionNo: existing.revisionNo || normalizeDespatchRevisionNo(existing.version || 1),
      boxDimensionsText: existing.boxDimensionsText,
      packageLength: existing.packageLength,
      packageWidth: existing.packageWidth,
      packageHeight: existing.packageHeight,
      packageWeight: existing.packageWeight,
      notes: existing.notes,
      itemsSnapshot: JSON.stringify(items),
      updatedByUserId: userId,
      updatedByName: actorName,
      summary: changeSummary,
    });

    await historyRepo.save(historyEntry);

    try {
      await logRecordHistory({
        recordType: "DespatchNote",
        recordId: existing.id,
        action: currentVersion === 1 ? "created" : "updated",
        userId,
        fallbackName: actorName,
        summary: `Dispatch Note ${existing.despatchNumber} (Rev ${existing.revisionNo || currentVersion}): ${changeSummary}`,
      });
    } catch {
      // ignore
    }

    return res.json({
      ok: true,
      message: `Dispatch note saved (Rev. ${normalizeDespatchRevisionNo(existing.revisionNo || currentVersion)})`,
      despatchNote: {
        ...existing,
        items,
      },
    });
  } catch (err: any) {
    console.error("[saveDespatchNote] Error:", err);
    const msg = err?.message || "Failed to save dispatch note";
    if (/revision/i.test(msg) && /already used/i.test(msg)) {
      return res.status(400).json({ ok: false, message: msg });
    }
    return res.status(500).json({ ok: false, message: msg });
  }
};

export const getDespatchNoteHistory = async (req: Request, res: Response) => {
  try {
    const salesOrderId = Number(req.params.id);
    if (!salesOrderId || isNaN(salesOrderId)) {
      return res.status(400).json({ ok: false, message: "Valid sales order ID is required" });
    }

    const historyRepo = AppDataSource.getRepository(DespatchNoteHistory);
    const despatchNoteIdParam = req.query.despatchNoteId ? Number(req.query.despatchNoteId) : null;
    const where: { salesOrderId: number; despatchNoteId?: number } = { salesOrderId };
    if (despatchNoteIdParam) where.despatchNoteId = despatchNoteIdParam;
    const rows = await historyRepo.find({
      where,
      order: { version: "DESC", createdAt: "DESC" },
    });

    return res.json({
      ok: true,
      history: rows,
    });
  } catch (err: any) {
    console.error("[getDespatchNoteHistory] Error:", err);
    return res.status(500).json({ ok: false, message: err?.message || "Failed to fetch dispatch note history" });
  }
};

export const downloadDespatchNotePdf = async (req: Request, res: Response) => {
  try {
    const salesOrderId = Number(req.params.id);
    if (!salesOrderId || isNaN(salesOrderId)) {
      return res.status(400).json({ ok: false, message: "Valid sales order ID is required" });
    }

    const soRepo = AppDataSource.getRepository(SalesOrder);
    const order = await soRepo.findOne({
      where: { id: salesOrderId },
      relations: ["items", "customer", "quotation"],
    });

    if (!order) {
      return res.status(404).json({ ok: false, message: "Sales order not found" });
    }

    const versionParam = req.query.version ? Number(req.query.version) : null;
    const despatchNoteIdParam = req.query.despatchNoteId ? Number(req.query.despatchNoteId) : null;
    const dnRepo = AppDataSource.getRepository(DespatchNote);
    const historyRepo = AppDataSource.getRepository(DespatchNoteHistory);

    const activeDn = await resolveDespatchNoteForOrder(salesOrderId, despatchNoteIdParam);
    if (!activeDn) {
      return res.status(400).json({
        ok: false,
        message: "No dispatch note found. Record a shipment before generating a PDF.",
      });
    }
    let snapshotItems = await getDespatchNoteItemsSnapshot(activeDn.id);
    let boxDimensions = activeDn?.boxDimensionsText || "";
    let notes = activeDn?.notes || "";
    let revisionNo =
      (activeDn?.revisionNo && String(activeDn.revisionNo).trim()) ||
      String(activeDn?.version || 1).padStart(2, "0");
    let despatchNumber = activeDn?.despatchNumber || formatSoDespatchNumber(order.sales_order_number);
    let customerName = activeDn?.customerName || order.customer_name || order.customer?.customerName || "";
    let customerPo = await resolveSalesOrderCustomerPo(activeDn?.customerPo || order.customer_po, order.id);
    let shippingAddress =
      activeDn?.shippingAddress ||
      order.customer?.shippingAddress ||
      order.customer_address ||
      order.customer?.billingAddress ||
      order.customer?.address ||
      "";

    if (versionParam && activeDn.version !== versionParam) {
      const historical = await historyRepo.findOne({
        where: { salesOrderId, despatchNoteId: activeDn.id, version: versionParam },
      });
      if (historical) {
        // Historical audit downloads keep that snapshot's internal version as the Rev label.
        revisionNo = String(historical.version).padStart(2, "0");
        boxDimensions = historical.boxDimensionsText || "";
        notes = historical.notes || "";
        if (historical.itemsSnapshot) {
          try {
            const parsed = JSON.parse(historical.itemsSnapshot);
            // Keep historical qty/layout, but Batch Ref must always be the line's job number
            const liveBatchByItemNo = new Map(
              (snapshotItems as Array<{ itemNumber?: number; batchRef?: string }>).map((row) => [
                Number(row.itemNumber || 0),
                String(row.batchRef || "N/A"),
              ])
            );
            snapshotItems = (Array.isArray(parsed) ? parsed : []).map((row: any, idx: number) => ({
              ...row,
              batchRef:
                liveBatchByItemNo.get(Number(row.itemNumber || idx + 1)) ||
                row.batchRef ||
                "N/A",
            }));
          } catch {
            // fallback
          }
        }
      }
    }

    const formattedDate = new Date().toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "2-digit",
      year: "2-digit",
    });

    const contactName =
      (order.quotation ? order.quotation.customer_contact : null) ||
      (order.customer ? order.customer.pointsOfContact : null) ||
      order.customer_contact ||
      order.customer_name ||
      order.customer?.customerName ||
      "-";
    const customerEmail = order.customer_email || order.customer?.emailAddress || "-";
    const customerPhone = order.customer_phone || order.customer?.phoneNo || "-";
    const billingAddress = order.customer_address || order.customer?.billingAddress || order.customer?.address || "-";
    const paymentTerms = order.payment_terms || order.customer?.paymentTerms || "Net 30";
    const shippingMethod = order.shipping_method || order.customer?.shippingMethod || "-";
    const salesPerson = order.sales_person || "-";

    const revisionLabel = (() => {
      const str = String(revisionNo ?? "01").trim() || "01";
      return /^\d+$/.test(str) ? str.padStart(2, "0") : str;
    })();

    const pdfData: DespatchNotePdfData = {
      despatchNumber,
      docCode: "SI-QC-039",
      revisionNo: revisionLabel,
      revDate: formattedDate,
      customer: customerName,
      contactName,
      customerEmail,
      customerPhone,
      customerPO: customerPo,
      salesOrderNumber: order.sales_order_number,
      salesPerson,
      date: formattedDate,
      billingAddress,
      shippingAddress,
      paymentTerms,
      shippingMethod,
      items: snapshotItems as DespatchNotePdfData["items"],
      boxDimensions: boxDimensions || (activeDn?.packageLength && activeDn?.packageWidth && activeDn?.packageHeight
        ? `${activeDn.packageLength} × ${activeDn.packageWidth} × ${activeDn.packageHeight} cm${activeDn.packageWeight ? ` (weight approx. ${/kg|lb/i.test(String(activeDn.packageWeight)) ? activeDn.packageWeight : `${activeDn.packageWeight} kgs`})` : ''}`
        : ""),
      notes: notes || undefined,
      signatureKind: activeDn.signatureKind ?? null,
      signaturePayload: activeDn.signaturePayload ?? null,
      signatureDisplayName: activeDn.signatureDisplayName ?? null,
    };

    const pdfBuffer = await generateDespatchNotePDF(pdfData);

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${despatchNumber}_Rev${revisionLabel}.pdf"`
    );
    return res.send(pdfBuffer);
  } catch (err: any) {
    console.error("[downloadDespatchNotePdf] Error:", err);
    return res.status(500).json({ ok: false, message: err?.message || "Failed to generate dispatch note PDF" });
  }
};
