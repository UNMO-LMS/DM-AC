import { PurchaseOrder } from "../entity/PurchaseOrder";
import { PurchaseOrderItem } from "../entity/PurchaseOrderItem";
import {
  formatDate,
  formatMoney,
  PoCustomerVendorDataService,
} from "./poCustomerVendorContextBuilder";
import { normalizeAiMessage } from "./aiMessageNormalizer";

export type POFieldIntent =
  | "vendor_name"
  | "status"
  | "receiving_status"
  | "po_type"
  | "items_list"
  | "item_cost"
  | "tax"
  | "discount"
  | "ship_to"
  | "bill_to"
  | "lead_time"
  | "linked_sales_order"
  | "linked_job"
  | "comments"
  | "attachments"
  | "full_details"
  | "exists_check";

export interface PoSessionContext {
  lastPONumber?: string;
  lastCustomerCode?: string;
  lastCustomerName?: string;
  lastVendorCode?: string;
  lastVendorName?: string;
  lastIntent?: string;
}

export const PO_FOCUSED_SYSTEM_PROMPT = `You are AmpraCore's ERP assistant for Purchase Orders, Customers, and Vendors.
Give SHORT, DIRECT answers using only LIVE DATA below.
Format currency with 2 decimal places. If a field is empty, say "not specified".`;

export function extractPONumber(text: string): string | null {
  const normalized = normalizeAiMessage(text)
    .replace(/\bp\.?\s*o\.?\b/gi, "po")
    .replace(/\bp0(?=[#\s-]?\d)/gi, "po");

  if (
    /\b(sales\s+orders?|so[-\s#]?\d)\b/i.test(normalized) &&
    !/\b(purchase\s+orders?|po[#\s-]?\d)\b/i.test(normalized)
  ) {
    return null;
  }

  const patterns = [
    /\bpo\s*#\s*(\d+)\b/i,
    /\bpo[-\s#]+(\d+)\b/i,
    /purchase\s+orders?[-\s#]*(\d+)\b/i,
    /(?:purchase\s+order|po)\s*.*?(\d{2,6})\s*\??\s*$/i,
  ];

  for (const pattern of patterns) {
    const match = normalized.match(pattern);
    if (match?.[1]) {
      const digits = match[1].replace(/^0+/, "") || match[1];
      return `PO#${digits.padStart(5, "0")}`;
    }
  }
  return null;
}

export function detectPOFieldIntent(msg: string): POFieldIntent {
  const m = msg.toLowerCase();

  if (/(vendor\s*name|who is the vendor|supplier\s*name|which vendor|which supplier)/.test(m)) {
    return "vendor_name";
  }
  if (/(receiving\s*status|received|not received|receipt\s*status)/.test(m)) {
    return "receiving_status";
  }
  if (/(current status|what.*status|status of|po status|order status)/.test(m)) {
    return "status";
  }
  if (/(po\s*type|purchase\s*order\s*type|subcontractor)/.test(m)) {
    return "po_type";
  }
  if (/(tax|vat)/.test(m)) return "tax";
  if (/(discount)/.test(m)) return "discount";
  if (/(ship\s*to|shipping\s*address|deliver\s*to)/.test(m)) return "ship_to";
  if (/(bill\s*to|billing)/.test(m)) return "bill_to";
  if (/(lead\s*time|delivery\s*lead)/.test(m)) return "lead_time";
  if (/(sales\s+order).*(linked|associated)|linked.*sales\s+order/.test(m)) {
    return "linked_sales_order";
  }
  if (/(job).*(linked|associated)|linked.*job/.test(m)) return "linked_job";
  if (/(item.*cost|line.*cost|total\s*cost|how much|grand total)/.test(m) && !/list.*item/.test(m)) {
    return "item_cost";
  }
  if (/(what.*item|list.*item|items.*in|show.*item|line\s*items?)/.test(m)) {
    return "items_list";
  }
  if (/(comment|note)/.test(m)) return "comments";
  if (/(attachment|file|document)/.test(m)) return "attachments";
  if (/(does.*exist|is there a purchase)/.test(m)) return "exists_check";
  if (/(do we have|find|show|overview|details|tell me about)/.test(m)) {
    return "full_details";
  }
  return "full_details";
}

export function isPOFieldQuestion(message: string): boolean {
  const intent = detectPOFieldIntent(message);
  if (intent !== "full_details" && intent !== "exists_check") return true;
  return (
    /\b(this|that|the|its)\b/i.test(message) ||
    /\b(purchase\s+order|po[#\s-]?\d)/i.test(message)
  );
}

export function formatPOFieldAnswer(
  po: PurchaseOrder | null,
  fieldIntent: POFieldIntent
): string {
  if (!po) return "Purchase order not found. Please check the number and try again.";

  const num = po.poNumber;
  const vendor = po.vendor?.vendorName || "not specified";
  const items = po.items || [];
  const total = PoCustomerVendorDataService.calcPoLineTotal(po);

  switch (fieldIntent) {
    case "vendor_name":
      return `Vendor for ${num}: ${vendor}`;
    case "status":
      return `Status of ${num}: ${po.status || "not specified"}`;
    case "receiving_status":
      return `Receiving status of ${num}: ${po.receivingStatus || "not specified"}`;
    case "po_type":
      return `Type of ${num}: ${po.poType || "not specified"}`;
    case "items_list": {
      if (!items.length) return `No line items on ${num}.`;
      return (
        `Items on ${num}:\n` +
        items
          .map(
            (i: PurchaseOrderItem, idx) =>
              `${idx + 1}. ${i.itemNumber || i.itemDescription || "Item"} — Qty: ${i.orderQuantity} | ${formatMoney(i.unitPrice)} each | Subtotal: ${formatMoney(i.subtotal)}`
          )
          .join("\n")
      );
    }
    case "item_cost":
      return `${num} total: ${formatMoney(total)} (discount: ${formatMoney(po.discount)}, tax: ${po.includeTax ? formatMoney(po.tax) : "not included"})`;
    case "tax":
      return po.includeTax
        ? `${num} — Tax included: ${formatMoney(po.tax)}`
        : `${num} — Tax is not included.`;
    case "discount":
      return `Discount on ${num}: ${formatMoney(po.discount)}`;
    case "ship_to":
      return `Ship to for ${num}: ${po.shipTo || "not specified"}`;
    case "bill_to":
      return `Bill to for ${num}: ${po.billTo || "not specified"}`;
    case "lead_time":
      return `Lead time for ${num}: ${po.leadTimeDays != null ? `${po.leadTimeDays} days` : "not specified"}`;
    case "linked_sales_order":
      return po.salesOrder?.sales_order_number
        ? `${num} is linked to ${po.salesOrder.sales_order_number}`
        : po.salesOrderId
          ? `${num} linked to sales order ID ${po.salesOrderId}`
          : `${num} is not linked to a sales order.`;
    case "linked_job":
      return po.salesOrderItemJobId
        ? `${num} is linked to Job #${po.salesOrderItemJobId}`
        : `${num} is not linked to a job.`;
    case "comments": {
      const comments = po.comments || [];
      if (!comments.length) return `No comments on ${num}.`;
      return comments.map((c) => `• ${c.commentText}`).join("\n");
    }
    case "attachments": {
      const atts = po.attachments || [];
      if (!atts.length) return `No attachments on ${num}.`;
      return atts.map((a) => `• ${a.fileName || a.filePath || "attachment"}`).join("\n");
    }
    case "exists_check":
      return `Yes, ${num} exists. Status: ${po.status || "not specified"} | Vendor: ${vendor}`;
    case "full_details":
    default: {
      const itemLines = items
        .map((i) => `  • ${i.itemNumber || i.itemDescription} (Qty: ${i.orderQuantity})`)
        .join("\n");
      return [
        `PURCHASE ORDER: ${num}`,
        `Vendor: ${vendor} | Status: ${po.status || "not specified"} | Receiving: ${po.receivingStatus || "not specified"}`,
        `Type: ${po.poType || "not specified"} | Total: ${formatMoney(total)} | Created: ${formatDate(po.createdDate)}`,
        `Items (${items.length}):`,
        itemLines || "  No items",
        po.salesOrder?.sales_order_number
          ? `Linked SO: ${po.salesOrder.sales_order_number}`
          : "",
      ]
        .filter(Boolean)
        .join("\n");
    }
  }
}

export async function handlePOQuery(
  userMessage: string,
  sessionCtx: PoSessionContext
): Promise<{ reply: string; updatedContext: PoSessionContext }> {
  const poNum = extractPONumber(userMessage) ?? sessionCtx.lastPONumber ?? null;
  if (!poNum) {
    return {
      reply: "Please mention a purchase order number, e.g. PO#00001 or 'purchase order 1'.",
      updatedContext: sessionCtx,
    };
  }

  const po = await PoCustomerVendorDataService.getPurchaseOrderByNumber(poNum);
  const fieldIntent = detectPOFieldIntent(userMessage);
  const reply = formatPOFieldAnswer(po, fieldIntent);

  return {
    reply,
    updatedContext: {
      ...sessionCtx,
      lastPONumber: po?.poNumber || poNum,
      lastIntent: fieldIntent,
    },
  };
}
