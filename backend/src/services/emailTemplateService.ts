import * as fs from "fs";
import * as path from "path";
import { resolveAppUrl } from "../utils/urlHelper";
import {
  NewTaskEmailProps,
  RelatedReferenceItem,
  renderNewTaskEmailHtml,
} from "../templates/NewTaskEmail";
import {
  SystemNoticeDetailRow,
  SystemNoticeEmailProps,
  renderSystemNoticeEmailHtml,
} from "../templates/SystemNoticeEmail";
import {
  clockInImagesUrl,
  pruneUnusedCidAttachments,
  resolveEmailAssetBase,
  usesHostedEmailAssets,
} from "./emailAssetBase";

/** Resolve template path so it works in dev (src/templates) and production (dist/templates or cwd/src/templates). */
function resolveTemplatePath(relativePath: string): string {
  const fromDir = path.join(__dirname, "..", "templates");
  const fromCwd = path.join(process.cwd(), "src", "templates");
  const candidates = [
    path.join(fromDir, relativePath),
    path.join(fromCwd, relativePath),
    path.join(process.cwd(), "templates", relativePath),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return path.join(fromDir, relativePath);
}

/** Resolve public assets path (emails/images) for dev and production. */
function resolveAssetsPath(...parts: string[]): string {
  const candidates = [
    path.join(__dirname, "..", "..", "public", ...parts),
    path.join(__dirname, "..", "public", ...parts),
    path.join(process.cwd(), "public", ...parts),
    path.join(process.cwd(), "backend", "public", ...parts),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return candidates[0];
}

export interface DailyAdminBriefData {
  dateLabel: string;
  purchaseOrdersSection: string;
  salesOrdersSection: string;
  employeesOnLeaveSection: string;
  contractReviewsSection: string;
  invoicesSection: string;
}

export interface NewTaskCreatedData {
  taskTitle: string;
  headerTitleLine1?: string;
  headerTitleLine2?: string;
  headerSubtitle?: string;
  priority?: string;
  department?: string;
  createdBy?: string;
  assignedTo?: string;
  dueDate?: string;
  status?: string;
  description?: string;
  referenceBlock?: string;
  relatedReferences?: RelatedReferenceItem[];
  recipientEmail?: string;
}

export interface SalesOrderEmailData {
  customerName: string;
  salesOrderNumber: string;
  feedbackUrl?: string;
}

export interface SystemNoticeData {
  title: string;
  dateLabel?: string;
  bodyHtml: string;
  mainTitle?: string;
  greeting?: string;
  subtitle?: string;
  details?: Array<{ label: string; value: string; isStatus?: boolean; isPriority?: boolean; isLink?: boolean }>;
  recipientEmail?: string;
}

const CLOCK_IN_IMAGES_DIR = path.join(__dirname, "..", "..", "public", "assets", "clock-in-email", "images");
const NEW_TASK_IMAGES_DIR = path.join(__dirname, "..", "..", "public", "assets", "emails", "new-task");

export class EmailTemplateService {
  /**
   * AmpraCore-styled system notice (auth, login/logout, daily calendar, reminders, director summaries).
   */
  public static buildSystemNotice(data: SystemNoticeData): { html: string; attachments: any[] } {
    const assetBase = resolveEmailAssetBase();
    const useHostedAssets = usesHostedEmailAssets();

    const baseImageSpecs: Record<string, { dir: string; filename: string }> = {
      "si-logo.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "si-logo.png" },
      "header-calender.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "header-calender.png" },
      "strategic-watermark.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "strategic-watermark.png" },
      "dotted-watermark.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "dotted-watermark.png" },
      "mail-outline.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "mail-outline.png" },
      "ampracorelogo.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "ampracorelogo.png" },
      "icon-web.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "social-web.png" },
      "icon-phone.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "icon-phone.png" },
      "icon-pin.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "icon-pin.png" },
      "task-details-header.png": { dir: NEW_TASK_IMAGES_DIR, filename: "task-details-header.png" },
    };

    const imageAssets: Record<string, string> = {};
    const attachments: any[] = [];

    const cidHeader = "img_Header_png";
    if (useHostedAssets) {
      imageAssets["Header.png"] = `${assetBase}/assets/clock-in-email/images/Header.png`;
    } else {
      imageAssets["Header.png"] = `cid:${cidHeader}`;
      const headerPath = path.join(CLOCK_IN_IMAGES_DIR, "Header.png");
      if (fs.existsSync(headerPath)) {
        attachments.push({
          filename: "Header.png",
          content: fs.readFileSync(headerPath),
          cid: cidHeader,
          contentDisposition: "inline",
          contentType: "image/png",
        });
      }
    }

    for (const [key, spec] of Object.entries(baseImageSpecs)) {
      if (useHostedAssets) {
        const subPath = spec.dir === CLOCK_IN_IMAGES_DIR ? "clock-in-email/images" : "emails/new-task";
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

    const dateLabel =
      data.dateLabel ||
      new Date().toLocaleDateString("en-GB", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
      });

    const detailRows: SystemNoticeDetailRow[] = (data.details || []).map((d) => ({
      label: d.label,
      value: String(d.value ?? "—"),
      isStatus: d.isStatus,
      isPriority: d.isPriority,
      isLink: d.isLink || String(d.value).includes("@"),
    }));

    const props: SystemNoticeEmailProps = {
      dateRangeLabel: dateLabel,
      mainTitle: data.mainTitle || "SYSTEM NOTIFICATION",
      title: data.title || "Notification",
      greeting: data.greeting || "Hello,",
      subtitle: data.subtitle || "Please review the notification details below.",
      detailRows,
      bodyHtml: data.bodyHtml,
      imageAssets,
    };

    const html = renderSystemNoticeEmailHtml(props);
    return { html, attachments: pruneUnusedCidAttachments(html, attachments) };
  }

  /**
   * Reads the template and injects dynamic content.
   */
  public static buildDailyAdminBrief(data: DailyAdminBriefData): { html: string; attachments: any[] } {
    const templatePath = resolveTemplatePath("dailyAdminBrief.html");
    return this.buildEmail(templatePath, data, "daily-admin");
  }

  /**
   * Builds the New Task Created React email template with full dynamic fields and CID image attachments.
   */
  public static buildNewTaskCreated(data: NewTaskCreatedData): { html: string; attachments: any[] } {
    const assetBase = resolveEmailAssetBase();
    const useHostedAssets = usesHostedEmailAssets();

    // 1. Parse referenceBlock if relatedReferences is empty
    let relatedReferences = data.relatedReferences || [];
    if (relatedReferences.length === 0 && data.referenceBlock && data.referenceBlock.trim()) {
      const parts = data.referenceBlock.split("\n");
      for (const line of parts) {
        const cleaned = line.trim();
        if (!cleaned) continue;
        if (cleaned.includes(":")) {
          const [typeStr, labelStr] = cleaned.split(":");
          relatedReferences.push({
            type: typeStr.trim(),
            label: labelStr.trim(),
          });
        } else {
          relatedReferences.push({
            type: "Reference",
            label: cleaned,
          });
        }
      }
    }

    // 2. Determine which reference icons are actually used in this email
    const usedRefIcons = new Set<string>();
    for (const ref of relatedReferences) {
      const lowerType = (ref.type || "").toLowerCase();
      if (lowerType.includes("purchase")) usedRefIcons.add("ref-po.png");
      else if (lowerType.includes("contract")) usedRefIcons.add("ref-cr.png");
      else if (lowerType.includes("job")) usedRefIcons.add("ref-job.png");
      else if (lowerType.includes("sales")) usedRefIcons.add("ref-so.png");
      else usedRefIcons.add("ref-so.png");
    }

    // Base layout images
    const baseImageSpecs: Record<string, { dir: string; filename: string }> = {
      "si-logo.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "si-logo.png" },
      "header-calender.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "header-calender.png" },
      "strategic-watermark.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "strategic-watermark.png" },
      "dotted-watermark.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "dotted-watermark.png" },
      "mail-outline.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "mail-outline.png" },
      "ampracorelogo.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "ampracorelogo.png" },
      "icon-web.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "social-web.png" },
      "icon-phone.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "icon-phone.png" },
      "icon-pin.png": { dir: CLOCK_IN_IMAGES_DIR, filename: "icon-pin.png" },
      "task-details-header.png": { dir: NEW_TASK_IMAGES_DIR, filename: "task-details-header.png" },
      "description-header.png": { dir: NEW_TASK_IMAGES_DIR, filename: "description-header.png" },
      "related-ref-header.png": { dir: NEW_TASK_IMAGES_DIR, filename: "related-ref-header.png" },
      "row-title.png": { dir: NEW_TASK_IMAGES_DIR, filename: "row-title.png" },
      "row-user.png": { dir: NEW_TASK_IMAGES_DIR, filename: "row-user.png" },
      "row-date.png": { dir: NEW_TASK_IMAGES_DIR, filename: "row-date.png" },
      "row-department.png": { dir: NEW_TASK_IMAGES_DIR, filename: "row-department.png" },
      "row-priority.png": { dir: NEW_TASK_IMAGES_DIR, filename: "row-priority.png" },
      "row-status.png": { dir: NEW_TASK_IMAGES_DIR, filename: "row-status.png" },
    };

    const refIconSpecs: Record<string, { dir: string; filename: string }> = {
      "ref-so.png": { dir: NEW_TASK_IMAGES_DIR, filename: "ref-so.png" },
      "ref-po.png": { dir: NEW_TASK_IMAGES_DIR, filename: "ref-po.png" },
      "ref-cr.png": { dir: NEW_TASK_IMAGES_DIR, filename: "ref-cr.png" },
      "ref-job.png": { dir: NEW_TASK_IMAGES_DIR, filename: "ref-job.png" },
    };

    const imageSpecs: Record<string, { dir: string; filename: string }> = { ...baseImageSpecs };
    for (const iconKey of usedRefIcons) {
      if (refIconSpecs[iconKey]) {
        imageSpecs[iconKey] = refIconSpecs[iconKey];
      }
    }

    const imageAssets: Record<string, string> = {};
    const attachments: any[] = [];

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
        const subPath = spec.dir === CLOCK_IN_IMAGES_DIR ? "clock-in-email/images" : "emails/new-task";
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

    const props: NewTaskEmailProps = {
      taskTitle: data.taskTitle,
      headerTitleLine1: data.headerTitleLine1,
      headerTitleLine2: data.headerTitleLine2,
      headerSubtitle: data.headerSubtitle,
      assignedTo: data.assignedTo,
      dueDate: data.dueDate,
      department: data.department,
      priority: data.priority,
      createdBy: data.createdBy,
      status: data.status,
      description: data.description,
      relatedReferences,
      imageAssets,
    };

    const html = renderNewTaskEmailHtml(props);
    return { html, attachments: pruneUnusedCidAttachments(html, attachments) };
  }

  /**
   * Reads the Sales Order In Progress template.
   */
  public static buildSalesOrderInProgress(data: SalesOrderEmailData): { html: string; attachments: any[] } {
    const templatePath = resolveTemplatePath("salesOrderInProgress.html");
    return this.buildEmail(templatePath, data, "sales-order");
  }

  /**
   * Reads the Sales Order Completed template.
   */
  public static buildSalesOrderCompleted(data: SalesOrderEmailData): { html: string; attachments: any[] } {
    const templatePath = resolveTemplatePath("salesOrderCompleted.html");
    return this.buildEmail(templatePath, data, "sales-order");
  }

  private static buildEmail(templatePath: string, data: any, assetSubDir: string): { html: string; attachments: any[] } {
    let html = "";
    try {
      html = fs.readFileSync(templatePath, "utf-8");
    } catch (err) {
      console.error(`Error reading ${path.basename(templatePath)} template:`, err);
      return { html: `<p>Error loading email template. Please check server logs.</p>`, attachments: [] };
    }

    const appUrl = resolveAppUrl();
    const attachments: any[] = [];
    const attachedFilenames = new Set<string>();

    const embedImageAsCid = (filename: string) => {
      const imgPath = resolveAssetsPath("assets", "emails", assetSubDir, filename);
      if (fs.existsSync(imgPath)) {
        const uniqueCid = `img_${filename.replace(/[^a-zA-Z0-9]/g, "")}`;
        if (!attachedFilenames.has(filename)) {
          attachments.push({
            filename,
            path: imgPath,
            cid: uniqueCid,
            contentDisposition: "inline",
          });
          attachedFilenames.add(filename);
        }
        return `cid:${uniqueCid}`;
      }
      return `${appUrl}/assets/emails/${assetSubDir}/${filename}`;
    };

    if (data.dateLabel !== undefined) html = html.replace(/{{DATE_LABEL}}/g, data.dateLabel || "");
    if (data.purchaseOrdersSection !== undefined) html = html.replace(/{{PURCHASE_ORDERS_SECTION}}/g, data.purchaseOrdersSection || "");
    if (data.salesOrdersSection !== undefined) html = html.replace(/{{SALES_ORDERS_SECTION}}/g, data.salesOrdersSection || "");
    if (data.employeesOnLeaveSection !== undefined) html = html.replace(/{{EMPLOYEES_ON_LEAVE_SECTION}}/g, data.employeesOnLeaveSection || "");
    if (data.contractReviewsSection !== undefined) html = html.replace(/{{CONTRACT_REVIEWS_SECTION}}/g, data.contractReviewsSection || "");
    if (data.invoicesSection !== undefined) html = html.replace(/{{INVOICES_SECTION}}/g, data.invoicesSection || "");

    if (data.taskTitle !== undefined) html = html.replace(/{{TASK_TITLE}}/g, data.taskTitle || "");
    if (data.priority !== undefined) html = html.replace(/{{PRIORITY}}/g, data.priority || "");
    if (data.department !== undefined) html = html.replace(/{{DEPARTMENT}}/g, data.department || "");
    if (data.createdBy !== undefined) html = html.replace(/{{CREATED_BY}}/g, data.createdBy || "");
    if (data.assignedTo !== undefined) html = html.replace(/{{ASSIGNED_TO}}/g, data.assignedTo || "");
    if (data.dueDate !== undefined) html = html.replace(/{{DUE_DATE}}/g, (data.dueDate && String(data.dueDate).trim()) ? data.dueDate : "—");
    if (data.status !== undefined) html = html.replace(/{{STATUS}}/g, data.status || "");
    if (data.description !== undefined) html = html.replace(/{{DESCRIPTION}}/g, data.description || "");
    if (data.referenceBlock !== undefined) html = html.replace(/{{REFERENCE_BLOCK}}/g, data.referenceBlock || "");

    if (data.customerName !== undefined) html = html.replace(/{{CUSTOMER_NAME}}/g, data.customerName || "Customer");
    if (data.salesOrderNumber !== undefined) html = html.replace(/{{SALES_ORDER_NUMBER}}/g, data.salesOrderNumber || "");
    if (data.feedbackUrl !== undefined) html = html.replace(/{{FEEDBACK_URL}}/g, data.feedbackUrl || "");

    if (data.title !== undefined) html = html.replace(/{{TITLE}}/g, data.title || "");
    if (data.bodyHtml !== undefined) html = html.replace(/{{BODY_HTML}}/g, data.bodyHtml || "");

    html = html.replace(/{{APP_URL}}/g, appUrl);

    const escapedAppUrl = appUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const regex = new RegExp(`${escapedAppUrl}/assets/emails/${assetSubDir}/([a-zA-Z0-9_\\-\\.]+)`, 'g');
    html = html.replace(regex, (match, filename) => {
      return embedImageAsCid(filename);
    });

    return { html, attachments };
  }
}
