import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { Quotation } from "../entity/Quotation";
import { SalesOrder } from "../entity/SalesOrder";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { SalesOrderItemAttachment } from "../entity/SalesOrderItemAttachment";

const OPEN_QUOTATION_STATUSES = ["draft", "sent", "open", "active", "pending", "review", "negotiation"];
const OPEN_SALES_ORDER_STATUSES = ["pending", "in-progress", "on-hold", "draft", "active", "processing"];

function formatMoney(amount: number | string | null | undefined, currency = "GBP"): string {
  const n = Number(amount);
  if (!Number.isFinite(n)) return "not specified";
  const symbol = currency === "GBP" ? "£" : currency === "USD" ? "$" : `${currency} `;
  return `${symbol}${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "not specified";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function parseAttachments(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return raw ? [raw] : [];
  }
}

export interface SalesOrderLiveSummary {
  total: number;
  open: number;
  unpaid: number;
  overdueDeliveries: number;
  upcomingDeliveries: number;
  unpaidInvoices: number;
}

export class QuotationSODataService {
  static async getQuotationByNumber(ref: string) {
    if (!AppDataSource.isInitialized) return null;
    const repo = AppDataSource.getRepository(Quotation);
    const exact = await repo.findOne({
      where: { quotation_number: ref },
      relations: ["items", "comments", "salesOrder"],
    });
    if (exact) return exact;

    const digits = ref.replace(/\D/g, "");
    if (!digits) return null;

    return repo
      .createQueryBuilder("q")
      .leftJoinAndSelect("q.items", "items")
      .leftJoinAndSelect("q.comments", "comments")
      .leftJoinAndSelect("q.salesOrder", "salesOrder")
      .where("q.quotation_number LIKE :pat", { pat: `%${digits}%` })
      .orderBy("q.id", "DESC")
      .getOne();
  }

  static async getPendingQuotations() {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(Quotation);
    return repo
      .createQueryBuilder("q")
      .where("LOWER(q.status) IN (:...statuses)", {
        statuses: OPEN_QUOTATION_STATUSES.map((s) => s.toLowerCase()),
      })
      .orderBy("q.quoted_date", "DESC")
      .addOrderBy("q.createdAt", "DESC")
      .getMany();
  }

  static async getExpiredQuotations() {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(Quotation);
    const today = new Date().toISOString().split("T")[0];
    return repo
      .createQueryBuilder("q")
      .where("q.expiration_date < :today", { today })
      .andWhere("LOWER(q.status) NOT IN (:...statuses)", {
        statuses: ["approved", "accepted", "won", "completed", "closed", "cancelled"],
      })
      .orderBy("q.expiration_date", "DESC")
      .getMany();
  }

  static async getQuotationsByCustomer(customerName: string) {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(Quotation);
    return repo
      .createQueryBuilder("q")
      .where("q.customer_name LIKE :name", { name: `%${customerName}%` })
      .orderBy("q.quoted_date", "DESC")
      .addOrderBy("q.createdAt", "DESC")
      .getMany();
  }

  static async getQuotationsBySalesPerson(salesPerson: string) {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(Quotation);
    return repo
      .createQueryBuilder("q")
      .where("q.sales_person LIKE :sp", { sp: `%${salesPerson}%` })
      .orderBy("q.quoted_date", "DESC")
      .addOrderBy("q.createdAt", "DESC")
      .getMany();
  }

  static async getRecentQuotations(limit = 10) {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(Quotation);
    return repo.find({
      order: { createdAt: "DESC" },
      take: limit,
    });
  }

  static async getHighPriorityQuotations() {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(Quotation);
    return repo
      .createQueryBuilder("q")
      .where("LOWER(q.priority) = :priority", { priority: "high" })
      .orderBy("q.quoted_date", "DESC")
      .getMany();
  }

  static async getQuotationSummary() {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(Quotation);
    return repo
      .createQueryBuilder("q")
      .select("q.status", "status")
      .addSelect("COUNT(*)", "count")
      .addSelect("SUM(q.total_amount)", "total_value")
      .groupBy("q.status")
      .getRawMany();
  }

  static async getSalesOrderByNumber(ref: string) {
    if (!AppDataSource.isInitialized) return null;
    const repo = AppDataSource.getRepository(SalesOrder);
    const exact = await repo.findOne({
      where: { sales_order_number: ref },
      relations: ["items", "comments", "quotation"],
    });
    if (exact) return exact;

    const digits = ref.replace(/\D/g, "");
    if (!digits) return null;

    return repo
      .createQueryBuilder("so")
      .leftJoinAndSelect("so.items", "items")
      .leftJoinAndSelect("so.comments", "comments")
      .leftJoinAndSelect("so.quotation", "quotation")
      .where("so.sales_order_number LIKE :pat", { pat: `%${digits}%` })
      .orderBy("so.id", "DESC")
      .getOne();
  }

  static async getSalesOrderByInvoiceReference(ref: string) {
    if (!AppDataSource.isInitialized) return null;
    const repo = AppDataSource.getRepository(SalesOrder);
    const exact = await repo.findOne({
      where: [
        { quickbooksInvoiceDocNumber: ref },
        { xeroInvoiceNumber: ref },
      ],
      relations: ["items", "comments", "quotation"],
    });
    if (exact) return exact;

    const digits = String(ref).replace(/\D/g, "");
    if (!digits) return null;

    return repo
      .createQueryBuilder("so")
      .leftJoinAndSelect("so.items", "items")
      .leftJoinAndSelect("so.comments", "comments")
      .leftJoinAndSelect("so.quotation", "quotation")
      .where(
        "so.quickbooks_invoice_doc_number LIKE :pat OR so.xero_invoice_number LIKE :pat",
        { pat: `%${digits}%` }
      )
      .orderBy("so.id", "DESC")
      .getOne();
  }

  static async getSalesOrderLiveSummary() {
    if (!AppDataSource.isInitialized) {
      return {
        total: 0,
        open: 0,
        unpaid: 0,
        overdueDeliveries: 0,
        upcomingDeliveries: 0,
        unpaidInvoices: 0,
      };
    }

    const repo = AppDataSource.getRepository(SalesOrder);
    const today = new Date().toISOString().split("T")[0];
    const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      .toISOString()
      .split("T")[0];

    const [total, open, unpaid, unpaidInvoices] = await Promise.all([
      repo.count(),
      repo
        .createQueryBuilder("so")
        .where("LOWER(so.status) IN (:...statuses)", {
          statuses: OPEN_SALES_ORDER_STATUSES.map((s) => s.toLowerCase()),
        })
        .getCount(),
      repo
        .createQueryBuilder("so")
        .where("LOWER(so.payment_status) IN (:...statuses)", {
          statuses: ["unpaid", "partial"],
        })
        .getCount(),
      repo
        .createQueryBuilder("so")
        .where("LOWER(so.payment_status) IN (:...statuses)", {
          statuses: ["unpaid", "partial"],
        })
        .andWhere(
          "(so.quickbooks_invoice_doc_number IS NOT NULL OR so.xero_invoice_number IS NOT NULL)"
        )
        .getCount(),
    ]);

    const overdueResult = await repo
      .createQueryBuilder("so")
      .select("COUNT(DISTINCT so.id)", "count")
      .leftJoin("so.items", "item")
      .where("item.delivery_due_date < :today", {
        today,
      })
      .andWhere("LOWER(so.status) NOT IN (:...statuses)", {
        statuses: ["completed", "cancelled", "canceled", "delivered"],
      })
      .getRawOne();

    const upcomingResult = await repo
      .createQueryBuilder("so")
      .select("COUNT(DISTINCT so.id)", "count")
      .leftJoin("so.items", "item")
      .where("item.delivery_due_date BETWEEN :today AND :nextWeek", {
        today,
        nextWeek,
      })
      .andWhere("LOWER(so.status) NOT IN (:...statuses)", {
        statuses: ["completed", "cancelled", "canceled", "delivered"],
      })
      .getRawOne();

    return {
      total,
      open,
      unpaid,
      unpaidInvoices,
      overdueDeliveries: Number(overdueResult?.count || 0),
      upcomingDeliveries: Number(upcomingResult?.count || 0),
    };
  }

  static async getSalesOrderJobs(soId: number, itemIds: number[]) {
    if (!itemIds.length) return [];
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    return jobRepo.find({
      where: { item: { id: In(itemIds) } },
      relations: ["item"],
      order: { id: "ASC" },
    });
  }

  static async getPurchaseOrdersForSalesOrder(soId: number) {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(PurchaseOrder);
    return repo.find({
      where: { salesOrder: { id: soId } },
      relations: ["vendor"],
      order: { id: "DESC" },
    });
  }

  static async getSalesOrderItemAttachments(soId: number, itemIds: number[]) {
    if (!itemIds.length) return [];
    const attRepo = AppDataSource.getRepository(SalesOrderItemAttachment);
    return attRepo.find({
      where: {
        salesOrder: { id: soId },
        item: { id: In(itemIds) },
      },
      relations: ["item"],
    });
  }

  static async getOpenSalesOrders() {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(SalesOrder);
    return repo
      .createQueryBuilder("so")
      .where("LOWER(so.status) IN (:...statuses)", {
        statuses: OPEN_SALES_ORDER_STATUSES.map((s) => s.toLowerCase()),
      })
      .orderBy("so.created_at", "DESC")
      .getMany();
  }

  static async getUnpaidSalesOrders() {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(SalesOrder);
    return repo
      .createQueryBuilder("so")
      .where("LOWER(so.payment_status) IN (:...statuses)", { statuses: ["unpaid", "partial"] })
      .orderBy("so.created_at", "DESC")
      .getMany();
  }

  static async getSalesOrdersByCustomer(customerName: string) {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(SalesOrder);
    return repo
      .createQueryBuilder("so")
      .where("so.customer_name LIKE :name", { name: `%${customerName}%` })
      .orderBy("so.created_at", "DESC")
      .getMany();
  }

  static async getSalesOrdersBySalesPerson(salesPerson: string) {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(SalesOrder);
    return repo
      .createQueryBuilder("so")
      .where("so.sales_person LIKE :sp", { sp: `%${salesPerson}%` })
      .orderBy("so.created_at", "DESC")
      .getMany();
  }

  static async getOverdueSalesOrders() {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(SalesOrder);
    const today = new Date().toISOString().split("T")[0];
    return repo
      .createQueryBuilder("so")
      .leftJoin("so.items", "item")
      .where("item.delivery_due_date < :today", { today })
      .andWhere("LOWER(so.status) NOT IN (:...statuses)", {
        statuses: ["completed", "cancelled", "canceled", "delivered"],
      })
      .distinct(true)
      .orderBy("so.created_at", "DESC")
      .getMany();
  }

  static async getSalesOrderSummary() {
    if (!AppDataSource.isInitialized) return [];
    const repo = AppDataSource.getRepository(SalesOrder);
    return repo
      .createQueryBuilder("so")
      .select("so.status", "status")
      .addSelect("COUNT(*)", "count")
      .addSelect("SUM(so.total_amount)", "total_value")
      .groupBy("so.status")
      .getRawMany();
  }
}

export async function getSalesOrderLiveSummary() {
  return QuotationSODataService.getSalesOrderLiveSummary();
}

export async function getInvoiceByNumber(invoiceNumber: string) {
  return QuotationSODataService.getSalesOrderByInvoiceReference(invoiceNumber);
}

export async function getDeliveryByNumber(deliveryReference: string) {
  return QuotationSODataService.getSalesOrderByNumber(deliveryReference);
}

export function formatQuotationForReply(q: Quotation | null): string {
  if (!q) return "Quotation not found.";

  const currency = q.currency_code || "USD";
  const items = (q.items || [])
    .map(
      (i) =>
        `  • ${i.item_title}${i.item_subtitle ? ` — ${i.item_subtitle}` : ""} | Qty: ${i.quantity} | Price: ${formatMoney(i.price, currency)} | Total: ${formatMoney(i.total, currency)}`
    )
    .join("\n");

  const comments = (q.comments || [])
    .map((c) => `  [${c.created_by}]: ${c.comment}`)
    .join("\n");

  const attachments = parseAttachments(q.attachments);
  const linkedSo = q.salesOrder?.sales_order_number
    ? q.salesOrder.sales_order_number
    : q.sales_order_id
      ? `ID ${q.sales_order_id}`
      : "Not converted";

  return [
    `QUOTATION: ${q.quotation_number}`,
    `Customer: ${q.customer_name || "not specified"} | Email: ${q.customer_email || "not specified"} | Phone: ${q.customer_phone || "not specified"}`,
    `Address: ${q.customer_address || "not specified"}`,
    `Status: ${q.status || "not specified"} | Priority: ${q.priority || "not specified"}`,
    `Sales Person: ${q.sales_person || "not specified"}`,
    `Quoted: ${formatDate(q.quoted_date)} | Expires: ${formatDate(q.expiration_date)}`,
    `Payment Terms: ${q.payment_terms || "not specified"} | Shipping: ${q.shipping_method || "not specified"}`,
    `Customer PO: ${q.customer_po || "not specified"}`,
    `Subtotal: ${formatMoney(q.subtotal, currency)} | Tax: ${formatMoney(q.tax_amount, currency)} | Total: ${formatMoney(q.total_amount, currency)}`,
    `Markup: ${q.markup_percent ?? 0}% | Include Tax: ${q.include_tax ? "Yes" : "No"}`,
    `Notes: ${q.customer_notes || "None"}`,
    `Linked Sales Order: ${linkedSo}`,
    `Attachments: ${attachments.length ? attachments.join(", ") : "None"}`,
    "",
    `ITEMS (${(q.items || []).length}):`,
    items || "  No items",
    "",
    "COMMENTS:",
    comments || "  No comments",
  ].join("\n");
}

export async function formatSalesOrderForReply(so: SalesOrder | null): Promise<string> {
  if (!so) return "Sales order not found.";

  const currency = so.currency_code || "USD";
  const itemIds = (so.items || []).map((i) => i.id);
  const [jobs, attachments] = await Promise.all([
    QuotationSODataService.getSalesOrderJobs(so.id, itemIds),
    QuotationSODataService.getSalesOrderItemAttachments(so.id, itemIds),
  ]);

  const jobsByItem = new Map<number, SalesOrderItemJob[]>();
  for (const job of jobs) {
    const itemId = job.item?.id;
    if (!itemId) continue;
    const list = jobsByItem.get(itemId) || [];
    list.push(job);
    jobsByItem.set(itemId, list);
  }

  const items = (so.items || [])
    .map((i) => {
      const itemJobs = jobsByItem.get(i.id) || [];
      const jobLines = itemJobs
        .map(
          (j) =>
            `      Job ${j.job_number || `#${j.id}`}: ${j.status} | Produced: ${j.produced_qty}/${j.ordered_qty} | Shipped: ${j.shipped_qty}`
        )
        .join("\n");
      const itemAtts = attachments
        .filter((a) => a.item?.id === i.id)
        .map((a) => a.fileName)
        .join(", ");

      return [
        `  • ${i.itemTitle}${i.itemSubtitle ? ` — ${i.itemSubtitle}` : ""}`,
        `    Qty: ${i.quantity} | Price: ${formatMoney(i.price, currency)} | Total: ${formatMoney(i.total, currency)}`,
        `    Ordered: ${formatDate(i.ordered_date)} | Production Due: ${formatDate(i.production_due_date)}`,
        `    Ship By: ${formatDate(i.ship_by_date)} | Delivery Due: ${formatDate(i.delivery_due_date)}`,
        `    Subcontracted: ${i.is_subcontracted ? "Yes" : "No"}`,
        itemAtts ? `    Attachments: ${itemAtts}` : null,
        itemJobs.length ? `    Jobs:\n${jobLines}` : null,
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n");

  const comments = (so.comments || [])
    .map((c) => `  [${c.created_by}]: ${c.comment}`)
    .join("\n");

  const orderAttachments = parseAttachments(so.attachments);
  const linkedQuotation = so.quotation?.quotation_number
    ? so.quotation.quotation_number
    : so.quotation_id
      ? `ID ${so.quotation_id}`
      : "None";

  return [
    `SALES ORDER: ${so.sales_order_number}`,
    `Customer: ${so.customer_name || "not specified"} | Email: ${so.customer_email || "not specified"} | Phone: ${so.customer_phone || "not specified"}`,
    `Address: ${so.customer_address || "not specified"}`,
    `Status: ${so.status || "not specified"} | Priority: ${so.priority || "not specified"}`,
    `Payment: ${so.payment_status || "not specified"} | Shipped: ${so.shipped_status || "not specified"}`,
    `Sales Person: ${so.sales_person || "not specified"}`,
    `Payment Terms: ${so.payment_terms || "not specified"} | Shipping: ${so.shipping_method || "not specified"}`,
    `Customer PO: ${so.customer_po || "not specified"}`,
    `Subtotal: ${formatMoney(so.subtotal, currency)} | Tax: ${formatMoney(so.tax_amount, currency)} | Total: ${formatMoney(so.total_amount, currency)}`,
    `Linked Quotation: ${linkedQuotation}`,
    `QuickBooks Invoice: ${so.quickbooksInvoiceDocNumber || "not specified"} | Balance: ${so.quickbooksBalance != null ? formatMoney(so.quickbooksBalance, currency) : "not specified"}`,
    `Notes: ${so.customer_notes || "None"}`,
    `Order Attachments: ${orderAttachments.length ? orderAttachments.join(", ") : "None"}`,
    "",
    `ITEMS (${(so.items || []).length}):`,
    items || "  No items",
    "",
    "COMMENTS:",
    comments || "  No comments",
  ].join("\n");
}

export function formatListForReply(records: Quotation[] | SalesOrder[], type: "quotation" | "so"): string {
  if (!records.length) {
    return `No ${type === "quotation" ? "quotations" : "sales orders"} found.`;
  }

  return records
    .map((r) => {
      if (type === "quotation") {
        const q = r as Quotation;
        const currency = q.currency_code || "USD";
        return `• ${q.quotation_number} | ${q.customer_name || "not specified"} | Status: ${q.status || "not specified"} | Total: ${formatMoney(q.total_amount, currency)} | Date: ${formatDate(q.quoted_date || q.createdAt)}`;
      }
      const so = r as SalesOrder;
      const currency = so.currency_code || "USD";
      return `• ${so.sales_order_number} | ${so.customer_name || "not specified"} | Status: ${so.status || "not specified"} | Payment: ${so.payment_status || "not specified"} | Total: ${formatMoney(so.total_amount, currency)}`;
    })
    .join("\n");
}
