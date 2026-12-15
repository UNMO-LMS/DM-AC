import { showConfirmModal } from "../components/ui/ConfirmModal";
import { salesOrderService } from "../api/salesOrderService";
import { quotationService } from "../api/quotationService";
import { itemDetailHref } from "./itemDetailUtils";
import { getPersistedQuotationItemId } from "./quotationLineItems";
import toast from "react-hot-toast";

/** Sub-contract lines skip in-house BOM/routing requirements (vendor builds the part). */
export function isQuotationLineSubcontracted(line: {
  is_subcontracted?: boolean;
  pricing_mode?: string | null;
  pricingMode?: string | null;
}): boolean {
  const mode = String(line.pricing_mode || line.pricingMode || "").toLowerCase();
  return mode === "subcon" || line.is_subcontracted === true;
}

function resolveQuotationLineIdFromOption(item: {
  id?: number;
  quotationItemId?: number | null;
}): number | null {
  const persisted = getPersistedQuotationItemId(item as Parameters<typeof getPersistedQuotationItemId>[0]);
  if (persisted != null) return persisted;
  const raw = item.id;
  if (raw != null && Number.isFinite(Number(raw)) && Number(raw) > 0) return Number(raw);
  return null;
}

/** Lines eligible for SO transfer — use API snapshot (isWon), not stale canvas state. */
export function mapQuotationApiLinesForMaterializePrompt(
  quoteItems: Array<Record<string, unknown>> | null | undefined
) {
  return (quoteItems || [])
    .filter((qi) => {
      const subtitle = String(qi.item_subtitle || qi.itemSubtitle || "");
      if (subtitle === "__ADDITIONAL_COST__") return false;
      return qi.isWon === true;
    })
    .map((qi) => ({
      id: qi.id != null ? Number(qi.id) : undefined,
      quotationItemId: qi.id != null ? Number(qi.id) : null,
      itemId: (qi.itemId ?? qi.item_id ?? null) as number | null,
      item: qi.item,
      item_title: String(qi.item_title || qi.itemTitle || ""),
      item_subtitle: (qi.item_subtitle ?? qi.itemSubtitle ?? null) as string | null,
      pricing_mode: (qi.pricing_mode ?? qi.pricingMode ?? null) as string | null,
      isWon: qi.isWon === true,
      is_subcontracted: Boolean(qi.is_subcontracted),
    }));
}

export function isManualSalesOrderLine(item: {
  itemId?: number | null;
  is_subcontracted?: boolean;
  pricing_mode?: string | null;
  pricingMode?: string | null;
  catalog_item_id?: number | null;
}): boolean {
  const mode = String(item.pricing_mode || item.pricingMode || "").toLowerCase();
  const catalogId = (item as { catalog_item_id?: number | null }).catalog_item_id;
  return mode === "manual" || (!item.itemId && !catalogId && !item.is_subcontracted);
}

export function needsSalesOrderLineMaterializePrompt(item: {
  itemId?: number | null;
  is_subcontracted?: boolean;
  pricing_mode?: string | null;
  pricingMode?: string | null;
  catalog_item_id?: number | null;
  item_subtitle?: string | null;
  item?: { status?: string | null } | null;
}): boolean {
  if (isTemporarySalesOrderLine(item)) return true;
  if (!isManualSalesOrderLine(item)) return false;
  const isDraftItem = String(item.item?.status || "").toLowerCase() === "draft";
  return !item.itemId || isDraftItem;
}

export async function appendSalesOrderLineNote(
  orderId: number,
  lineId: number,
  noteLine: string
): Promise<void> {
  const order = await salesOrderService.getById(orderId);
  const items = (order.items || []).map((it) => {
    const existing = String(it.notes || it.item_notes || "").trim();
    const notes =
      Number(it.id) === Number(lineId)
        ? existing
          ? `${existing}\n${noteLine}`
          : noteLine
        : it.notes || it.item_notes || null;
    return {
      id: it.id,
      itemTitle: it.itemTitle,
      itemSubtitle: it.itemSubtitle ?? "",
      notes,
      itemId: it.itemId ?? null,
      price: Number(it.price) || 0,
      quantity: Number(it.quantity) || 1,
      total: Number(it.total) || 0,
      is_subcontracted: it.is_subcontracted,
      vendor_id: it.vendor_id ?? null,
      markup_pct: it.markup_pct ?? it.markupPct ?? null,
      fulfillmentMode: it.fulfillmentMode ?? null,
      reserve_qty: it.reserve_qty ?? 0,
      pricing_mode: it.pricing_mode ?? it.pricingMode ?? null,
      free_issue: it.free_issue,
      quotation_item_id: it.quotation_item_id ?? null,
    };
  });
  await salesOrderService.update(orderId, { items } as Parameters<typeof salesOrderService.update>[1]);
}

export function isTemporaryQuotationLine(line: {
  itemId?: number | null;
  item?: { status?: string | null } | null;
  pricing_mode?: string | null;
  pricingMode?: string | null;
  item_subtitle?: string | null;
  isWon?: boolean;
}): boolean {
  if (line.item_subtitle === "__ADDITIONAL_COST__") return false;
  if (line.isWon !== true) return false;
  if (!line.itemId) {
    const mode = String(line.pricing_mode || line.pricingMode || "").toLowerCase();
    return (
      mode === "manual" ||
      mode === "calculator" ||
      mode === "subcon" ||
      mode === "temporary" ||
      mode === ""
    );
  }
  const catalogStatus = String(line.item?.status || "").trim();
  if (catalogStatus === "Active") return false;
  if (catalogStatus === "Draft") return true;
  return false;
}

export function isTemporarySalesOrderLine(item: {
  itemId?: number | null;
  item?: { status?: string | null } | null;
  pricing_mode?: string | null;
  pricingMode?: string | null;
  item_subtitle?: string | null;
  itemSubtitle?: string | null;
}): boolean {
  const mode = String(item.pricing_mode || item.pricingMode || "").toLowerCase();
  if (mode === "manual") return false;
  const subtitle = item.item_subtitle ?? item.itemSubtitle;
  if (subtitle === "__ADDITIONAL_COST__") return false;
  if (!item.itemId) {
    return (
      mode === "manual" ||
      mode === "calculator" ||
      mode === "subcon" ||
      mode === "temporary" ||
      mode === ""
    );
  }
  const catalogStatus = String(item.item?.status || "").trim();
  if (catalogStatus === "Active") return false;
  if (catalogStatus === "Draft") return true;
  // Sticky "temporary" on a linked catalog row with unknown status: still treat as temporary.
  return mode === "temporary";
}

type MaterializeFlow = "createSalesOrder" | "addToSalesOrder";

function materializeConfirmMessage(
  flow: MaterializeFlow,
  itemLabel: string,
  single: boolean,
  subconOnly: boolean
): string {
  const setupHint = subconOnly
    ? "activate the catalog item for subcontract purchase orders (no in-house BOM or routing required)"
    : "set its BOM and routing";
  const setupHintPlural = subconOnly
    ? "activate the catalog items for subcontract purchase orders (no in-house BOM or routing required)"
    : "set their BOM and routing";

  if (flow === "addToSalesOrder") {
    return single
      ? `Are you sure you want to make ${itemLabel} permanent? Selecting Yes will permanently add the item and ${setupHint}. Selecting No will still add the line to the sales order as a temporary catalog item.`
      : `Are you sure you want to make ${itemLabel} permanent? Selecting Yes will permanently add the items and ${setupHintPlural}. Selecting No will still add the lines to the sales order as temporary catalog items.`;
  }
  return single
    ? `Are you sure you want to make ${itemLabel} permanent? Selecting Yes will permanently add the item and allow you to ${setupHint}. Selecting No will continue creating the Sales Order as a temporary item.`
    : `Are you sure you want to make ${itemLabel} permanent? Selecting Yes will permanently add the items and allow you to ${setupHintPlural}. Selecting No will continue creating the Sales Order as temporary items.`;
}

/** Check and prompt to make temporary quotation items permanent before creating a Sales Order. */
export async function promptMaterializeQuotationTemporaryItems(
  quotationId: number,
  options?: {
    /** createSalesOrder = new SO flow; addToSalesOrder = partial-won accept onto linked SO */
    flow?: MaterializeFlow;
    items?: Array<{
      id?: number;
      quotationItemId?: number | null;
      itemId?: number | null;
      item?: any;
      item_title?: string;
      itemTitle?: string;
      item_subtitle?: string | null;
      pricing_mode?: string | null;
      pricingMode?: string | null;
      isWon?: boolean;
    }>;
    onProceed?: () => void;
    /** Quotation flows: skip temp-item and BOM/routing modals (handle on sales order instead). */
    skipQuotationPrompts?: boolean;
  }
): Promise<"created" | "proceeded" | "cancelled" | "opened"> {
  const flow: MaterializeFlow = options?.flow ?? "createSalesOrder";

  if (options?.skipQuotationPrompts) {
    options?.onProceed?.();
    return Promise.resolve("proceeded");
  }

  const scopeSourceLines = (options?.items || [])
    .filter((it) => it.isWon === true)
    .filter(isTemporaryQuotationLine);
  const scopedSubconOnly =
    scopeSourceLines.length > 0 &&
    scopeSourceLines.every((it) =>
      isQuotationLineSubcontracted({
        is_subcontracted: (it as { is_subcontracted?: boolean }).is_subcontracted,
        pricing_mode: it.pricing_mode,
        pricingMode: it.pricingMode,
      })
    );
  const scopedLineIds = new Set(
    scopeSourceLines
      .map((it) => resolveQuotationLineIdFromOption(it))
      .filter((lineId): lineId is number => lineId != null)
  );

  let tempItems: Array<{ id?: number; itemTitle: string; itemId?: number | null }> = [];

  const runProceedChain = async (): Promise<"opened" | "proceeded" | "cancelled"> => {
    const missing = (await fetchQuotationMissingBomRouting(quotationId)).filter(
      (row) => !isSubconLineMissingFromQuotation(options?.items, row.lineId)
    );
    if (missing.length > 0) {
      return promptMissingBomRoutingWarning(missing, options?.onProceed);
    }
    options?.onProceed?.();
    return "proceeded";
  };

  try {
    const res = await quotationService.getTemporaryItems(quotationId);
    if (res?.ok && Array.isArray(res.items) && res.items.length > 0) {
      let fromApi = res.items;
      if (flow === "createSalesOrder" && !options?.items?.length) {
        fromApi = [];
      } else if (options?.items?.length) {
        if (scopedLineIds.size > 0) {
          fromApi = fromApi.filter((it) => scopedLineIds.has(Number(it.lineId)));
        } else if (flow === "addToSalesOrder") {
          return runProceedChain();
        } else if (flow === "createSalesOrder") {
          fromApi = [];
        } else if (scopeSourceLines.length > 0) {
          const titles = new Set(
            scopeSourceLines.map((it) =>
              String(it.item_title || it.itemTitle || "")
                .trim()
                .toLowerCase()
            )
          );
          fromApi = fromApi.filter((it) =>
            titles.has(String(it.itemTitle || "").trim().toLowerCase())
          );
        } else {
          fromApi = [];
        }
      }
      tempItems = fromApi.map((it) => ({
        id: it.lineId,
        itemTitle: it.itemTitle,
        itemId: it.itemId,
      }));
    } else if (scopeSourceLines.length > 0) {
      tempItems = scopeSourceLines.map((it) => ({
        id: resolveQuotationLineIdFromOption(it) ?? undefined,
        itemTitle: String(it.item_title || it.itemTitle || "this item").trim(),
        itemId: it.itemId ?? null,
      }));
    }
  } catch (err) {
    console.warn("Could not check temporary items from API, falling back to local:", err);
    if (scopeSourceLines.length > 0) {
      tempItems = scopeSourceLines.map((it) => ({
        id: resolveQuotationLineIdFromOption(it) ?? undefined,
        itemTitle: String(it.item_title || it.itemTitle || "this item").trim(),
        itemId: it.itemId ?? null,
      }));
    }
  }

  if (flow === "addToSalesOrder" && scopedLineIds.size > 0) {
    tempItems = tempItems.filter(
      (it) => it.id != null && scopedLineIds.has(Number(it.id))
    );
  }

  if (tempItems.length === 0) {
    return runProceedChain();
  }

  const single = tempItems.length === 1;
  const itemLabel = single ? `"${tempItems[0].itemTitle}"` : "these items";

  return new Promise((resolve) => {
    showConfirmModal({
      title: single ? "Make this item permanent?" : "Make items permanent?",
      type: "info",
      wide: true,
      message: materializeConfirmMessage(flow, itemLabel, single, scopedSubconOnly),
      confirmText: "Yes",
      cancelText: "No",
      onConfirm: async () => {
        const scopedLineIds = tempItems
          .map((it) => it.id)
          .filter((lineId): lineId is number => lineId != null && Number(lineId) > 0);
        if (scopedLineIds.length === 0) {
          toast.error("Could not identify which line to make permanent. Continuing without changes.");
          await runProceedChain();
          resolve("proceeded");
          return;
        }
        try {
          const res = await quotationService.materializeTemporaryItems(
            quotationId,
            scopedLineIds
          );
          if (res?.materializedItems && res.materializedItems.length > 0) {
            for (const it of res.materializedItems) {
              const path = it.itemPath || itemDetailHref(it.id, { tab: "bom" });
              window.open(path, "_blank", "noopener,noreferrer");
            }
            toast.success(
              scopedSubconOnly
                ? "Item activated. Sub-contract lines do not need in-house BOM or routing."
                : "Item added. Set BOM and routing in the opened tab."
            );
          } else {
            toast("No catalog items were activated.", { icon: "ℹ️" });
          }
          await runProceedChain();
          resolve("created");
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to make item permanent.");
          await runProceedChain();
          resolve("proceeded");
        }
      },
      onCancel: async () => {
        toast(
          flow === "addToSalesOrder"
            ? "Keeping temporary item — adding to sales order next."
            : "Continuing to Sales Order with temporary item.",
          { icon: "ℹ️" }
        );
        await runProceedChain();
        resolve("proceeded");
      },
    });
  });
}

type MissingBomRoutingRow = {
  lineId: number;
  itemTitle: string;
  itemId: number;
  missingBom: boolean;
  missingRouting: boolean;
};

function isSubconLineMissingFromQuotation(
  items:
    | Array<{
        id?: number;
        quotationItemId?: number | null;
        is_subcontracted?: boolean;
        pricing_mode?: string | null;
        pricingMode?: string | null;
      }>
    | undefined,
  lineId: number
): boolean {
  if (!items?.length) return false;
  const line = items.find(
    (it) =>
      (it.id != null && Number(it.id) === lineId) ||
      (it.quotationItemId != null && Number(it.quotationItemId) === lineId)
  );
  if (!line) return false;
  return isQuotationLineSubcontracted(line);
}

async function fetchQuotationMissingBomRouting(
  quotationId: number
): Promise<MissingBomRoutingRow[]> {
  try {
    const res = await quotationService.getTemporaryItems(quotationId);
    if (!res?.ok || !Array.isArray(res.itemsMissingBomRouting)) return [];
    return res.itemsMissingBomRouting;
  } catch {
    return [];
  }
}

function formatMissingBomRoutingMessage(rows: MissingBomRoutingRow[]): string {
  const lines = rows.map((row) => {
    const parts: string[] = [];
    if (row.missingBom) parts.push("BOM");
    if (row.missingRouting) parts.push("routing");
    const need = parts.length ? parts.join(" and ") : "setup";
    return `• ${row.itemTitle} — ${need} still needs to be added in the item catalog`;
  });
  return [
    "The following catalog item(s) on this quotation are permanent but are not ready for production yet:",
    "",
    ...lines,
    "",
    "Add BOM and routing on the item record before creating jobs. You can still continue to the sales order now.",
  ].join("\n");
}

function promptMissingBomRoutingWarning(
  rows: MissingBomRoutingRow[],
  onProceed?: () => void
): Promise<"opened" | "proceeded" | "cancelled"> {
  return new Promise((resolve) => {
    showConfirmModal({
      title: rows.length === 1 ? "BOM and routing missing" : "BOM and routing missing on items",
      type: "warning",
      wide: true,
      message: formatMissingBomRoutingMessage(rows),
      confirmText: "Open item setup",
      cancelText: "Continue to sales order",
      onConfirm: () => {
        for (const row of rows) {
          window.open(
            itemDetailHref(row.itemId, {
              tab: !row.missingBom && row.missingRouting ? "routing" : "bom",
            }),
            "_blank",
            "noopener,noreferrer"
          );
        }
        toast("Add BOM and routing in the opened tab(s), then continue when ready.");
        resolve("opened");
      },
      onCancel: () => {
        resolve("proceeded");
        onProceed?.();
      },
    });
  });
}

/** Manual / temporary line — offer to make permanent and set BOM/routing before job creation. */
export function promptMaterializeManualCatalogItem(
  orderId: number,
  line: { id?: number; itemTitle?: string | null; itemId?: number | null }
): Promise<"created" | "declined" | "already_linked"> {
  const title = String(line.itemTitle || "this item").trim();
  if (!line.id) return Promise.resolve("declined");

  return new Promise((resolve) => {
    showConfirmModal({
      title: "Make this item permanent?",
      type: "info",
      wide: true,
      message:
        `Are you sure you want to make ${title !== "this item" ? `"${title}"` : "this item"} permanent? Selecting Yes will permanently add the item and allow you to set its BOM and routing.`,
      confirmText: "Yes",
      cancelText: "No",
      onConfirm: async () => {
        try {
          const res = await salesOrderService.materializeManualItem(orderId, line.id!);
          const targetId = res.itemId || line.itemId;
          const path =
            res.itemPath || (targetId ? itemDetailHref(targetId, { tab: "bom" }) : "");
          if (path) {
            window.open(path, "_blank", "noopener,noreferrer");
          }
          toast.success("Item added. Set BOM and routing, then create the job again.");
          resolve("created");
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to add item.");
          resolve("declined");
        }
      },
      onCancel: () => resolve("declined"),
    });
  });
}


