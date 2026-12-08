import path from "path";
import fs from "fs";
import { AppDataSource } from "../config/data-source";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { CalendarEvent } from "../entity/CalendarEvent";
import { User } from "../entity/User";
import { Contract } from "../entity/Contract";
import { ContractCommercialReview } from "../entity/ContractCommercialReview";
import { ContractProductionReview } from "../entity/ContractProductionReview";
import { ContractQualityReview } from "../entity/ContractQualityReview";
import { ContractSupplyChainReview } from "../entity/ContractSupplyChainReview";
import {
  DailyAdminBriefEmailProps,
  PurchaseOrderRow,
  SalesOrderRow,
  EmployeeOnLeaveRow,
  ContractReviewRow,
  MeetingDueRow,
  renderDailyAdminBriefEmailHtml,
} from "../templates/DailyAdminBriefEmail";
import { getCumulativeReceivedByPoItem } from "./poReceivingTotals.service";
import {
  clockInImagesUrl,
  pruneUnusedCidAttachments,
  resolveEmailAssetBase,
  usesHostedEmailAssets,
} from "./emailAssetBase";

const CLOCK_IN_IMAGES_DIR = path.join(__dirname, "..", "..", "public", "assets", "clock-in-email", "images");
const DAILY_ADMIN_IMAGES_DIR = path.join(__dirname, "..", "..", "public", "assets", "emails", "daily-admin");

export interface DailyAdminBriefData {
  dateRangeLabel: string;
  revDate: string;
  purchaseOrders: PurchaseOrderRow[];
  salesOrders: SalesOrderRow[];
  employeesOnLeave: EmployeeOnLeaveRow[];
  contractReviews: ContractReviewRow[];
  meetingsDue: MeetingDueRow[];
}

function calculatePendingDays(startDateStr: string | Date | undefined, today: Date): number {
  if (!startDateStr) return 0;
  const start = new Date(startDateStr);
  start.setHours(0, 0, 0, 0);
  const diffTime = Math.abs(today.getTime() - start.getTime());
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays || 1;
}

export async function fetchDailyAdminBriefData(targetDate: Date = new Date()): Promise<DailyAdminBriefData> {
  const today = new Date(targetDate);
  const todayStr = today.toISOString().slice(0, 10);
  today.setHours(0, 0, 0, 0);

  const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);
  const soItemRepo = AppDataSource.getRepository(SalesOrderItem);
  const eventRepo = AppDataSource.getRepository(CalendarEvent);
  const userRepo = AppDataSource.getRepository(User);
  const contractRepo = AppDataSource.getRepository(Contract);

  // 1. Warehouse arrivals — expected on/before today and not fully GRN-received (partial reappears daily)
  const poItems = await poItemRepo
    .createQueryBuilder("item")
    .leftJoinAndSelect("item.purchaseOrder", "po")
    .where("item.expected_receive_date IS NOT NULL")
    .andWhere("item.expected_receive_date <= :today", { today: todayStr })
    .andWhere("(po.receivingStatus IS NULL OR LOWER(po.receivingStatus) NOT IN (:...doneRecv))", {
      doneRecv: ["received"],
    })
    .andWhere("(po.status IS NULL OR LOWER(po.status) NOT LIKE :cancelled)", { cancelled: "%cancel%" })
    .getMany();

  const receivedByPo = new Map<number, Map<number, number>>();
  const purchaseOrders: PurchaseOrderRow[] = [];
  for (const item of poItems) {
    const ordered = Number(item.orderQuantity || 0);
    if (ordered <= 0) continue;

    let cum = receivedByPo.get(item.poId);
    if (!cum) {
      cum = await getCumulativeReceivedByPoItem(item.poId);
      receivedByPo.set(item.poId, cum);
    }
    const received = cum.get(item.id) ?? 0;
    const pending = Math.max(0, ordered - received);
    if (pending <= 0) continue;

    const poNo = item.purchaseOrder?.poNumber || `PO#${item.poId}`;
    const itemName = item.itemDescription?.trim() || item.itemNumber?.trim() || "Item";
    const etaDate = item.expectedReceiveDate ? new Date(item.expectedReceiveDate) : today;
    const eta = etaDate.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    const receivingStatus =
      received > 0 ? `Partially Received (${received}/${ordered})` : "Awaiting GRN";

    purchaseOrders.push({
      poNo,
      itemName,
      eta,
      quantity: `${pending} / ${ordered}`,
      receivingStatus,
    });
  }

  // 2. Sales Orders Shipping Today
  const soItems = await soItemRepo
    .createQueryBuilder("item")
    .leftJoinAndSelect("item.salesOrder", "so")
    .where("item.ship_by_date = :today", { today: todayStr })
    .getMany();

  const salesOrders: SalesOrderRow[] = soItems.map((item) => {
    const soNo = item.salesOrder?.sales_order_number || `SO#${item.salesOrder?.id || "Unknown"}`;
    const itemName = item.itemTitle || "Item";
    const val = Number(item.total || 0);
    const formattedVal = `£${val.toLocaleString("en-GB", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
    return {
      soNo,
      itemName,
      quantity: item.quantity || 0,
      value: formattedVal,
    };
  });

  // 3. Employees on Leave Today
  const absenceEvents = await eventRepo
    .createQueryBuilder("ev")
    .where("ev.type = :absenceType", { absenceType: "absence" })
    .andWhere("ev.startDate <= :today", { today: todayStr })
    .andWhere("(ev.endDate IS NULL OR ev.endDate >= :today)", { today: todayStr })
    .getMany();

  // 3b. Meetings & tasks due today (calendar)
  const dueCalendar = await eventRepo
    .createQueryBuilder("ev")
    .where("ev.type IN (:...types)", { types: ["event", "task", "appointment"] })
    .andWhere("(ev.isCompleted = 0 OR ev.isCompleted IS NULL)")
    .andWhere(
      `((ev.date = :today) OR (ev.deadline IS NOT NULL AND DATE(ev.deadline) = :today) OR (ev.startDate <= :today AND (ev.endDate IS NULL OR ev.endDate >= :today)))`,
      { today: todayStr }
    )
    .orderBy("ev.startTime", "ASC")
    .getMany();

  const meetingsDue: MeetingDueRow[] = dueCalendar.map((ev) => {
    const typeLabel =
      ev.type === "appointment" ? "Meeting" : ev.type === "task" ? "Task" : "Event";
    let time = "All day";
    if (ev.startTime) {
      const start = String(ev.startTime).slice(0, 5);
      const end = ev.endTime ? String(ev.endTime).slice(0, 5) : "";
      time = end ? `${start}–${end}` : start;
    } else if (ev.deadline) {
      time = new Date(ev.deadline).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    }
    return {
      title: ev.title || "Untitled",
      time,
      type: typeLabel,
    };
  });

  const absenceUserIds = Array.from(
    new Set([
      ...absenceEvents.map((e) => e.assignedTo).filter(Boolean),
      ...absenceEvents.map((e) => e.createdBy).filter(Boolean),
    ])
  ) as number[];

  const usersById: Record<number, User> = {};
  if (absenceUserIds.length > 0) {
    const safeUsers = await userRepo.createQueryBuilder("user").where("user.id IN (:...ids)", { ids: absenceUserIds }).getMany();
    safeUsers.forEach((u) => (usersById[u.id] = u));
  }

  const employeesOnLeave: EmployeeOnLeaveRow[] = absenceEvents.map((ev) => {
    const user = usersById[ev.assignedTo || ev.createdBy];
    const name = user ? user.fullName : ev.title || "Employee";
    const department = user?.designation || user?.department || "-";
    const leaveType = ev.leaveType || "Leave";
    const notes = ev.description || "Medical Rest";
    return {
      name,
      department,
      leaveType,
      notes,
    };
  });

  // 4. Contract Reviews
  const contracts = await contractRepo.find();
  const commRepo = AppDataSource.getRepository(ContractCommercialReview);
  const prodRepo = AppDataSource.getRepository(ContractProductionReview);
  const qualRepo = AppDataSource.getRepository(ContractQualityReview);
  const suppRepo = AppDataSource.getRepository(ContractSupplyChainReview);

  const contractReviews: ContractReviewRow[] = [];
  for (const contract of contracts) {
    if (contract.status === "Approved" || contract.status === "Cancelled" || contract.cancellation === "Yes") continue;

    let responsible = null;
    let pendingDays = 0;

    const commRev = await commRepo.findOne({ where: { contractId: contract.id } });
    const prodRev = await prodRepo.findOne({ where: { contractId: contract.id } });
    const qualRev = await qualRepo.findOne({ where: { contractId: contract.id } });
    const suppRev = await suppRepo.findOne({ where: { contractId: contract.id } });

    if (!contract.contractNo || !contract.customerName || !contract.partNo) {
      responsible = "Review Details";
      pendingDays = calculatePendingDays(contract.createdAt, today);
    } else if (!commRev || commRev.isCompleted !== "Yes") {
      responsible = "Commercial Review";
      pendingDays = calculatePendingDays(contract.createdAt, today);
    } else if (!prodRev || prodRev.isCompleted !== "Yes") {
      responsible = "Production Technical / Review";
      pendingDays = calculatePendingDays(commRev.completedAt || contract.createdAt, today);
    } else if (!qualRev || qualRev.isCompleted !== "Yes") {
      responsible = "Quality Review";
      pendingDays = calculatePendingDays(prodRev.completedAt || contract.createdAt, today);
    } else if (!suppRev || suppRev.isCompleted !== "Yes") {
      responsible = "Supply Chain Review";
      pendingDays = calculatePendingDays(qualRev.completedAt || contract.createdAt, today);
    } else if (contract.status !== "Approved") {
      responsible = "Final Approval";
      pendingDays = calculatePendingDays(suppRev.completedAt || contract.createdAt, today);
    }

    if (responsible) {
      contractReviews.push({
        crNo: contract.contractNo || `CR#${contract.id}`,
        customer: contract.customerName || "Unknown",
        daysPending: pendingDays,
        responsible,
      });
    }
  }

  const dateRangeLabel = today.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const revDate = today.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });

  return {
    dateRangeLabel,
    revDate,
    purchaseOrders,
    salesOrders,
    employeesOnLeave,
    contractReviews,
    meetingsDue,
  };
}

export async function buildReactDailyAdminBriefEmail(
  data: DailyAdminBriefData,
  recipientEmailOrUnsubscribeUrl: string = "#"
): Promise<{
  html: string;
  attachments: Array<{
    filename: string;
    content: Buffer;
    cid?: string;
    contentDisposition?: "inline" | "attachment";
    contentType?: string;
  }>;
}> {
  const websiteUrl = process.env.COMPANY_WEBSITE_URL || "www.strategic-innovations.co.uk";
  void recipientEmailOrUnsubscribeUrl;

  const assetBase = resolveEmailAssetBase();
  const useHostedAssets = usesHostedEmailAssets();

  // Header via hosted URL for Outlook VML. CID orphans issue solved.
  const imageSpecs: Record<string, { dir: string; filename: string }> = {
    "si-logo.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "si-logo.png" },
    "header-calender.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "header-calender.png" },
    "strategic-watermark.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "strategic-watermark.png" },
    "dotted-watermark.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "dotted-watermark.png" },
    "mail-outline.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "mail-outline.png" },
    "ampracorelogo.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "ampracorelogo.png" },
    "icon-web.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "social-web.png" },
    "icon-phone.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "icon-phone.png" },
    "icon-pin.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "icon-pin.png" },
    "po-icon.png": { dir: DAILY_ADMIN_IMAGES_DIR, filename: "PO.png" },
    "so-icon.png": { dir: DAILY_ADMIN_IMAGES_DIR, filename: "SO.png" },
    "leave-icon.png": { dir: DAILY_ADMIN_IMAGES_DIR, filename: "Employee-on-leave.png" },
    "contract-icon.png": { dir: DAILY_ADMIN_IMAGES_DIR, filename: "CR.png" },
  };

  const imageAssets: Record<string, string> = {};
  const attachments: Array<{
    filename: string;
    content: Buffer;
    cid?: string;
    contentDisposition?: "inline" | "attachment";
    contentType?: string;
  }> = [];

  if (useHostedAssets) {
    imageAssets["Header.png"] = clockInImagesUrl(assetBase, "Header.png");
  } else {
    const cid = "img_Header_png";
    imageAssets["Header.png"] = `cid:${cid}`;
    const headerPath = path.join(CLOCK_IN_IMAGES_DIR, "Header.png");
    if (fs.existsSync(headerPath)) {
      attachments.push({
        filename: "Header.png",
        content: fs.readFileSync(headerPath),
        cid,
        contentDisposition: "inline",
        contentType: "image/png",
      });
    }
  }

  for (const [key, spec] of Object.entries(imageSpecs)) {
    if (useHostedAssets) {
      const subPath = spec.dir === CLOCK_IN_IMAGES_DIR ? "clock-in-email/images" : "emails/daily-admin";
      imageAssets[key] = `${assetBase}/assets/${subPath}/${encodeURIComponent(spec.filename)}`;
    } else {
      const cid = "img_" + key.replace(/[^a-z0-9]/gi, "_");
      imageAssets[key] = `cid:${cid}`;
      const filePath = path.join(spec.dir, spec.filename);
      if (fs.existsSync(filePath)) {
        const ext = spec.filename.split(".").pop()?.toLowerCase();
        attachments.push({
          filename: spec.filename,
          content: fs.readFileSync(filePath),
          cid,
          contentDisposition: "inline",
          contentType: ext === "jpg" || ext === "jpeg" ? "image/jpeg" : "image/png",
        });
      }
    }
  }

  const props: DailyAdminBriefEmailProps = {
    dateRangeLabel: data.dateRangeLabel,
    revDate: data.revDate,
    purchaseOrders: data.purchaseOrders,
    salesOrders: data.salesOrders,
    employeesOnLeave: data.employeesOnLeave,
    contractReviews: data.contractReviews,
    meetingsDue: data.meetingsDue,
    imageAssets,
    websiteUrl,
  };

  const html = renderDailyAdminBriefEmailHtml(props);

  return { html, attachments: pruneUnusedCidAttachments(html, attachments) };
}
