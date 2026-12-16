import React, { useCallback, useEffect, useRef, useState } from "react";
import { CalendarClock, Loader2, Save } from "lucide-react";
import { TimelineDatePicker } from "./TimelineDatePicker";
/* change50: Quotation jaisa animated date picker */
import { QDatePicker } from "../quotations/design/QDatePicker";
import toast from "react-hot-toast";
import { notifyAutosavedThrottled } from "../../lib/autosaveToast"; /* change51 */
import { salesOrderService } from "../../api/salesOrderService";
import { SalesOrderSelectedLineCrBanner } from "./SalesOrderSelectedLineCrBanner";
import type { SalesOrderJobCreationGate } from "../../lib/salesOrderContractReview";

export interface ItemTimeline {
  ordered_date: string;
  production_due_date: string;
  ship_by_date: string;
  delivery_due_date: string;
  estimated_low_priority_date: string;
  estimated_moderate_priority_date: string;
}

export const emptyItemTimeline = (): ItemTimeline => ({
  ordered_date: "",
  production_due_date: "",
  ship_by_date: "",
  delivery_due_date: "",
  estimated_low_priority_date: "",
  estimated_moderate_priority_date: "",
});

const toInputDate = (v?: string | null) => (v ? String(v).split("T")[0] : "");

export const todayLocalYmd = (): string => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const withDefaultOrderedDate = (tl: ItemTimeline): ItemTimeline =>
  tl.ordered_date ? tl : { ...tl, ordered_date: todayLocalYmd() };

/** Build timeline draft from a sales order line row (API / soItems). */
export function itemTimelineFromSoItem(row: {
  ordered_date?: string | null;
  production_due_date?: string | null;
  productionDueDate?: string | null;
  ship_by_date?: string | null;
  shipByDate?: string | null;
  delivery_due_date?: string | null;
  deliveryDueDate?: string | null;
  estimated_low_priority_date?: string | null;
  estimated_moderate_priority_date?: string | null;
}): ItemTimeline {
  return withDefaultOrderedDate({
    ordered_date: toInputDate(row.ordered_date) || "",
    production_due_date:
      toInputDate(row.production_due_date) || toInputDate(row.productionDueDate),
    ship_by_date: toInputDate(row.ship_by_date) || toInputDate(row.shipByDate),
    delivery_due_date:
      toInputDate(row.delivery_due_date) || toInputDate(row.deliveryDueDate),
    estimated_low_priority_date: toInputDate(row.estimated_low_priority_date),
    estimated_moderate_priority_date: toInputDate(row.estimated_moderate_priority_date),
  });
}

const addDays = (iso: string, days: number): string => {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const FIELD_LABELS: Record<keyof ItemTimeline, string> = {
  ordered_date: "Ordered Date",
  production_due_date: "Production Due Date",
  ship_by_date: "Ship By Date",
  delivery_due_date: "Due Date",
  estimated_low_priority_date: "Low Priority Estimate",
  estimated_moderate_priority_date: "Moderate Priority Estimate",
};

const DATES_AFTER_ORDERED: (keyof ItemTimeline)[] = [
  "production_due_date",
  "ship_by_date",
  "delivery_due_date",
  "estimated_low_priority_date",
  "estimated_moderate_priority_date",
];

const clampMinDate = (dateStr: string, minDate: string): string => {
  if (!dateStr || !minDate) return dateStr;
  return dateStr < minDate ? minDate : dateStr;
};

export function applyDeliverableTimelineAutoDates(
  tl: ItemTimeline,
  shipManual: boolean,
  prodManual: boolean
): ItemTimeline {
  if (!tl.delivery_due_date) return tl;
  const ordered = toInputDate(tl.ordered_date);
  const next = { ...tl };
  if (!shipManual) {
    next.ship_by_date = clampMinDate(addDays(tl.delivery_due_date, -2), ordered);
  }
  if (!prodManual && next.ship_by_date) {
    next.production_due_date = clampMinDate(addDays(next.ship_by_date, -2), ordered);
  }
  return next;
}

function fillMissingCascadeFromDelivery(tl: ItemTimeline): ItemTimeline {
  if (!tl.delivery_due_date) return tl;
  const shipManual = Boolean(tl.ship_by_date);
  const prodManual = Boolean(tl.production_due_date);
  if (shipManual && prodManual) return tl;
  return applyDeliverableTimelineAutoDates(tl, shipManual, prodManual);
}

/** Returns validation error messages for a timeline draft. Empty = valid. */
export function validateItemTimelineDates(timeline: ItemTimeline): string[] {
  const errors: string[] = [];
  const ordered = toInputDate(timeline.ordered_date);

  if (ordered) {
    for (const key of DATES_AFTER_ORDERED) {
      const value = toInputDate(timeline[key]);
      if (!value) continue;
      if (value < ordered) {
        errors.push(`${FIELD_LABELS[key]} must be on or after the Ordered Date (${ordered}).`);
      }
    }
  }

  const prod = toInputDate(timeline.production_due_date);
  const ship = toInputDate(timeline.ship_by_date);
  const delivery = toInputDate(timeline.delivery_due_date);
  if (prod && ship && prod > ship) {
    errors.push(`Production Due Date (${prod}) must be on or before Ship By Date (${ship}).`);
  }
  if (ship && delivery && ship > delivery) {
    errors.push(`Ship By Date (${ship}) must be on or before Due Date (${delivery}).`);
  }
  if (prod && delivery && prod > delivery) {
    errors.push(`Production Due Date (${prod}) must be on or before Due Date (${delivery}).`);
  }

  const low = toInputDate(timeline.estimated_low_priority_date);
  const moderate = toInputDate(timeline.estimated_moderate_priority_date);
  if (low && moderate && !(low < moderate)) {
    errors.push("Low Priority Estimate must be earlier than Moderate Priority Estimate.");
  }

  return errors;
}

/** Resolve production due for job gating — prefers line item, then cached timeline draft. */
export function resolveProductionDueDate(
  item: {
    id?: number | null;
    production_due_date?: string | null;
    productionDueDate?: string | null;
  },
  timelineDrafts?: Record<number, ItemTimeline>
): string {
  const fromItem = item.production_due_date || item.productionDueDate;
  if (fromItem && String(fromItem).trim()) {
    return toInputDate(fromItem);
  }
  const id = item.id;
  if (id && timelineDrafts?.[id]?.production_due_date?.trim()) {
    return toInputDate(timelineDrafts[id].production_due_date);
  }
  return "";
}

/** Resolve delivery due for job / In Progress gating — prefers line item, then cached timeline draft. */
export function resolveDeliveryDueDate(
  item: {
    id?: number | null;
    delivery_due_date?: string | null;
    deliveryDueDate?: string | null;
  },
  timelineDrafts?: Record<number, ItemTimeline>
): string {
  const fromItem = item.delivery_due_date || item.deliveryDueDate;
  if (fromItem && String(fromItem).trim()) {
    return toInputDate(fromItem);
  }
  const id = item.id;
  if (id && timelineDrafts?.[id]?.delivery_due_date?.trim()) {
    return toInputDate(timelineDrafts[id].delivery_due_date);
  }
  return "";
}

export async function persistItemTimeline(
  orderId: number,
  itemId: number,
  timeline: ItemTimeline
): Promise<void> {
  const errors = validateItemTimelineDates(timeline);
  if (errors.length > 0) {
    const err = new Error(errors[0]);
    (err as any).status = 400;
    (err as any).validationErrors = errors;
    throw err;
  }
  /* change56: cache taake line switch par foran dikhe */
  timelineCache.set(`${orderId}:${itemId}`, { ...timeline });
  await salesOrderService.saveItemTimeline(orderId, itemId, {
    ordered_date: timeline.ordered_date || null,
    production_due_date: timeline.production_due_date || null,
    ship_by_date: timeline.ship_by_date || null,
    delivery_due_date: timeline.delivery_due_date || null,
    estimated_low_priority_date: timeline.estimated_low_priority_date || null,
    estimated_moderate_priority_date: timeline.estimated_moderate_priority_date || null,
  });
}

/* change56 */
const timelineCache = new Map<string, ItemTimeline>();

/* change57: page khulte hi har line ki dates le lo */
export async function prefetchItemTimeline(orderId: number, itemId: number): Promise<void> {
  const key = `${orderId}:${itemId}`;
  if (timelineCache.has(key)) return;
  try {
    const data = await salesOrderService.getItemTimeline(orderId, itemId);
    if (timelineCache.has(key)) return;
    timelineCache.set(
      key,
      fillMissingCascadeFromDelivery(
        withDefaultOrderedDate({
          ordered_date: toInputDate(data.ordered_date) || "",
          production_due_date: toInputDate(data.production_due_date),
          ship_by_date: toInputDate(data.ship_by_date),
          delivery_due_date: toInputDate(data.delivery_due_date),
          estimated_low_priority_date: toInputDate(data.estimated_low_priority_date),
          estimated_moderate_priority_date: toInputDate(data.estimated_moderate_priority_date),
        })
      )
    );
  } catch {
    /* click par dobara try hoga */
  }
}

interface Props {
  orderId: number;
  itemId: number | null;
  itemTitle: string;
  isReservedFromStock?: boolean;
  onSaved?: () => void;
  /** When true, renders only the date grid (no outer card) for use inside FormSection. */
  embedded?: boolean;
  /** Hide title/save chrome — parent FormSection owns the header. */
  hideHeader?: boolean;
  /**
   * Called whenever the current item's timeline draft changes.
   * Parent should cache drafts and persist them when the sales order is saved.
   */
  onDraftChange?: (itemId: number, timeline: ItemTimeline, dirty: boolean) => void;
  /** Optional: prefer parent-cached draft when switching items. */
  draftOverride?: ItemTimeline | null;
  /** Standalone mode (non-embedded) still exposes a save button unless hidden. */
  onRegisterActions?: (api: {
    saveAsync: () => Promise<void>;
    saving: boolean;
    loading: boolean;
  }) => void;
  /** Contract review rejected/pending — view-only timeline. */
  readOnly?: boolean;
  readOnlyCrGate?: SalesOrderJobCreationGate | null;
  /** Shown when the timeline is locked for a reason other than contract review. */
  readOnlyNotice?: string | null;
  /** Canvas line selected but not yet persisted on the sales order. */
  pendingSave?: boolean;
}

export const SalesOrderItemTimelinePanel: React.FC<Props> = ({
  orderId,
  itemId,
  itemTitle,
  isReservedFromStock = false,
  onSaved,
  embedded = false,
  hideHeader = false,
  onDraftChange,
  draftOverride,
  onRegisterActions,
  readOnly = false,
  readOnlyCrGate = null,
  readOnlyNotice = null,
  pendingSave = false,
}) => {
  const [timeline, setTimeline] = useState<ItemTimeline>(() => {
    if (draftOverride) return fillMissingCascadeFromDelivery(withDefaultOrderedDate(draftOverride));
    return timelineCache.get(`${orderId}:${itemId}`) ?? emptyItemTimeline();
  });
  const timelineRef = useRef(timeline);
  timelineRef.current = timeline;
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const manualShip = useRef(false);
  const manualProd = useRef(false);

  const onDraftChangeRef = useRef(onDraftChange);
  onDraftChangeRef.current = onDraftChange;

  useEffect(() => {
    if (!orderId || !itemId) {
      setTimeline(emptyItemTimeline());
      manualShip.current = false;
      manualProd.current = false;
      return;
    }

    if (draftOverride) {
      if (import.meta.env.DEV) {
        console.debug("[SO timeline draft cache]", { orderId, itemId, draftOverride });
      }
      let cached = withDefaultOrderedDate(draftOverride);
      cached = fillMissingCascadeFromDelivery(cached);
      setTimeline(cached);
      manualShip.current = !!draftOverride.ship_by_date;
      manualProd.current = !!draftOverride.production_due_date;
      return;
    }

    let cancelled = false;
    const cacheKey = `${orderId}:${itemId}`;
    const hit = timelineCache.get(cacheKey);
    if (hit) setTimeline(hit);
    (async () => {
      if (!hit) setLoading(true); /* change56: spinner sirf pehli baar */
      try {
        const data = await salesOrderService.getItemTimeline(orderId, itemId);
        if (cancelled) return;
        let tl = withDefaultOrderedDate({
          ordered_date: toInputDate(data.ordered_date) || "",
          production_due_date: toInputDate(data.production_due_date),
          ship_by_date: toInputDate(data.ship_by_date),
          delivery_due_date: toInputDate(data.delivery_due_date),
          estimated_low_priority_date: toInputDate(data.estimated_low_priority_date),
          estimated_moderate_priority_date: toInputDate(data.estimated_moderate_priority_date),
        });
        tl = fillMissingCascadeFromDelivery(tl);
        manualShip.current = Boolean(toInputDate(data.ship_by_date));
        manualProd.current = Boolean(toInputDate(data.production_due_date));
        if (import.meta.env.DEV) {
          console.debug("[SO timeline loaded]", { orderId, itemId, raw: data, normalized: tl });
        }
        timelineCache.set(cacheKey, tl);
        setTimeline(tl);
        const hadStoredOrdered = Boolean(toInputDate(data.ordered_date));
        onDraftChangeRef.current?.(itemId, tl, !hadStoredOrdered);
        if (!hadStoredOrdered && !readOnly) {
          void persistItemTimeline(orderId, itemId, tl)
            .then(() => {
              onDraftChangeRef.current?.(itemId, tl, false);
              onSaved?.();
            })
            .catch((err) => {
              console.error("Failed to save default ordered date:", err);
            });
        }
      } catch {
        if (!cancelled && !hit) toast.error("Failed to load item timeline.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Only when the SO line changes — not when parent re-renders (inline onDraftChange / draft cache).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, itemId]);

  const [autoSaving, setAutoSaving] = useState(false);
  const pendingPersistRef = useRef<ItemTimeline | null>(null);
  const persistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushPersist = useCallback(
    (next: ItemTimeline) => {
      if (!itemId || readOnly) return;
      onDraftChange?.(itemId, next, true);
      if (validateItemTimelineDates(next).length > 0) return;
      setAutoSaving(true);
      void persistItemTimeline(orderId, itemId, next)
        .then(() => {
          onDraftChange?.(itemId, next, false);
          onSaved?.();
          notifyAutosavedThrottled("Deliverable timeline saved automatically.", "timeline-auto-save"); /* change51 */
        })
        .catch((err) => {
          console.error("Failed to auto-save timeline:", err);
          toast.error(err?.response?.data?.message || err?.message || "Failed to save timeline.");
        })
        .finally(() => {
          setAutoSaving(false);
        });
    },
    [itemId, readOnly, onDraftChange, onSaved, orderId]
  );

  useEffect(() => {
    return () => {
      if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
    };
  }, []);

  const tryPersist = useCallback(
    (next: ItemTimeline) => {
      if (!itemId || readOnly) return;
      if (validateItemTimelineDates(next).length > 0) return;

      pendingPersistRef.current = next;
      if (persistTimerRef.current) clearTimeout(persistTimerRef.current);

      persistTimerRef.current = setTimeout(() => {
        const toSave = pendingPersistRef.current;
        pendingPersistRef.current = null;
        persistTimerRef.current = null;
        if (toSave) flushPersist(toSave);
      }, 400);
    },
    [itemId, readOnly, onDraftChange, flushPersist]
  );

  const setField = (key: keyof ItemTimeline, value: string) => {
    if (readOnly) return;
    let next: ItemTimeline = { ...timelineRef.current, [key]: value };

    if (key === "delivery_due_date") {
      manualShip.current = false;
      manualProd.current = false;
      next = applyDeliverableTimelineAutoDates(next, false, false);
    } else if (key === "ship_by_date") {
      manualShip.current = true;
      if (!manualProd.current && value) {
        next.production_due_date = clampMinDate(addDays(value, -2), toInputDate(next.ordered_date));
      }
    } else if (key === "production_due_date") {
      manualProd.current = true;
    }

    const errors = validateItemTimelineDates(next);
    if (errors.length > 0) {
      toast.error(errors[0]);
      return;
    }

    setTimeline(next);
    if (itemId) onDraftChange?.(itemId, next, true);
    tryPersist(next);
  };

  const handleSave = useCallback(async () => {
    if (readOnly) return;
    if (!itemId) {
      toast.error("Save the sales order first so this line item has an ID.");
      return;
    }
    const errors = validateItemTimelineDates(timeline);
    if (errors.length > 0) {
      toast.error(errors[0]);
      throw new Error(errors[0]);
    }
    setSaving(true);
    try {
      await persistItemTimeline(orderId, itemId, timeline);
      onDraftChange?.(itemId, timeline, false);
      onSaved?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to save timeline.");
      throw err;
    } finally {
      setSaving(false);
    }
  }, [itemId, orderId, timeline, onSaved, onDraftChange, readOnly]);

  useEffect(() => {
    if (!onRegisterActions) return;
    onRegisterActions({ saveAsync: handleSave, saving, loading });
  }, [onRegisterActions, saving, loading, handleSave]);

  if (!itemId) {
    return (
      <div
        className={
          embedded
            ? "rounded-xl border border-dashed border-[#e6e4e2] bg-[#fafafa] p-6 text-center text-[13px] text-[#6b6b70]"
            : "rounded-[24px] border border-dashed border-gray-200 bg-gray-50/50 p-8 text-center text-sm text-gray-500"
        }
      >
        {pendingSave
          ? "Save the sales order to create this line item — then you can set its deliverable timeline."
          : "Select a line item above to view and edit its deliverable timeline."}
      </div>
    );
  }

  /* change50: plain function (component nahi) taake re-render par picker band / re-animate na ho.
     Sales order line card (embedded) ma Quotation wala animated QDatePicker. */
  const renderDateField = (label: string, field: keyof ItemTimeline, required?: boolean) =>
    embedded ? (
      <QDatePicker
        key={field}
        label={label}
        value={timeline[field] || ""}
        required={required}
        readOnly={readOnly}
        min={field === "ordered_date" ? undefined : toInputDate(timeline.ordered_date) || undefined}
        onChange={(ymd) => setField(field, ymd)}
      />
    ) : (
      <TimelineDatePicker
        key={field}
        label={label}
        value={timeline[field] || ""}
        required={required}
        disabled={readOnly}
        onChange={(ymd) => setField(field, ymd)}
      />
    );

  const shortWindowWarning = (() => {
    const ordered = toInputDate(timeline.ordered_date);
    const delivery = toInputDate(timeline.delivery_due_date);
    if (!ordered || !delivery || delivery < ordered) return null;
    if (addDays(delivery, -4) < ordered) {
      return "Delivery window is shorter than standard lead time — dates were adjusted; please review Production Due and Ship By dates.";
    }
    return null;
  })();

  const dateGrid = (
    <div
      data-stock-reserved={isReservedFromStock ? "true" : undefined}
      className={
        embedded ? "so-timeline-dates" : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6"
      }
    >
      {shortWindowWarning ? (
        <div
          role="status"
          className="col-span-full rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800"
        >
          {shortWindowWarning}
        </div>
      ) : null}
      {renderDateField("Ordered Date", "ordered_date")}
      {/* change50: Production Due hamesha dikhe (pehle stock-reserved par gayab ho jata tha) */}
      {renderDateField(embedded ? "Production Due" : "Production Due Date", "production_due_date", true)}
      {renderDateField("Ship By Date", "ship_by_date")}
      {renderDateField(embedded ? "Delivery Due" : "Delivery Due Date", "delivery_due_date", true)}
      {renderDateField(embedded ? "Low Priority Est." : "Low Priority Completion", "estimated_low_priority_date")}
      {renderDateField(embedded ? "Moderate Priority Est." : "Moderate Priority Completion", "estimated_moderate_priority_date")}
      {embedded && autoSaving && (
        <div className="col-span-2 text-right text-[11px] font-semibold text-amber-700 flex items-center justify-end gap-1.5 py-0.5">
          <Loader2 className="w-3 h-3 animate-spin text-amber-600" />
          <span>Saving timeline dates…</span>
        </div>
      )}
    </div>
  );

  if (embedded) {
    return loading ? (
      <div className="flex justify-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#A00000]" />
      </div>
    ) : (
      <>
        {readOnly && readOnlyCrGate ? (
          <SalesOrderSelectedLineCrBanner gate={readOnlyCrGate} className="mb-3" />
        ) : null}
        {readOnly && readOnlyNotice ? (
          <p className="mb-3 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-[12px] font-medium text-gray-600">
            {readOnlyNotice}
          </p>
        ) : null}
        {dateGrid}
      </>
    );
  }

  return (
    <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm overflow-hidden">
      {!hideHeader && (
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] flex items-center justify-center text-[#2563EB] shrink-0">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-gray-900">Deliverable Timeline</h3>
              <p className="text-xs text-gray-500 truncate">{itemTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              void handleSave().then(() => toast.success("Timeline saved."));
            }}
            disabled={saving || loading}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#A00000] text-white text-sm font-bold hover:bg-[#8A0000] disabled:opacity-50 transition-colors"
          >
            <Save className="w-4 h-4" />
            {saving ? "Saving…" : "Save Timeline"}
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#A00000]" />
        </div>
      ) : (
        <div className="p-6">{dateGrid}</div>
      )}
    </div>
  );
};
