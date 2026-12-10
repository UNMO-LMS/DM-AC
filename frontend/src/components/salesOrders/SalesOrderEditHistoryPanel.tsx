import React, { useCallback, useEffect, useMemo, useState } from "react";
import { History, Loader2, RotateCcw } from "lucide-react";
import toast from "react-hot-toast";
import { salesOrderService } from "../../api/salesOrderService";
import { showConfirmModal } from "../ui/ConfirmModal";

export type SalesOrderHistoryVersion = {
  versionGroupId: string;
  createdAt: string;
  updatedBy: string | null;
  isRestore?: boolean;
  alreadyRestored?: boolean;
  summaries: string[];
  entries: Array<{
    id: number;
    salesOrderItemId: number | null;
    itemTitle: string | null;
    changeType: string;
    fieldName: string | null;
    oldValue: string | null;
    newValue: string | null;
  }>;
};

type Props = {
  salesOrderId: number;
  onHighlightFields?: (payload: {
    itemIds: number[];
    fields: string[];
    orderFields: string[];
  }) => void;
  /** Apply version values to the form as draft; parent must Save Sales Order to persist. Returns false if nothing applied. */
  onRestoreDraft?: (version: SalesOrderHistoryVersion) => boolean | void;
  /** Called after selecting a history entry (e.g. close the drawer). */
  onEntrySelect?: () => void;
  /** Line keys that already have a job — qty/price cannot be restored. */
  lockedItemKeys?: ReadonlySet<string>;
  readOnly?: boolean;
};

function formatWhen(iso: string) {
  try {
    return new Date(iso).toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

/**
 * Edit-history list body — same content chrome as CommentPanel (Activity + sort).
 * Used inside SalesOrderEditHistoryDrawer.
 */
export const SalesOrderEditHistoryPanel: React.FC<Props> = ({
  salesOrderId,
  onHighlightFields,
  onRestoreDraft,
  onEntrySelect,
  lockedItemKeys,
  readOnly,
}) => {
  const [loading, setLoading] = useState(false);
  const [versions, setVersions] = useState<SalesOrderHistoryVersion[]>([]);
  const [restoring, setRestoring] = useState<string | null>(null);
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const [previewVersionId, setPreviewVersionId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await salesOrderService.getItemEditHistory(salesOrderId);
      setVersions(res.versions || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to load edit history");
    } finally {
      setLoading(false);
    }
  }, [salesOrderId]);

  useEffect(() => {
    void load();
  }, [load]);

  const sorted = useMemo(() => {
    const list = [...versions];
    list.sort((a, b) => {
      const ta = new Date(a.createdAt).getTime();
      const tb = new Date(b.createdAt).getTime();
      return sort === "newest" ? tb - ta : ta - tb;
    });
    return list;
  }, [versions, sort]);

  const handleSelect = (v: SalesOrderHistoryVersion) => {
    setPreviewVersionId(v.versionGroupId);
    const itemIds = [
      ...new Set(
        (v.entries || [])
          .map((e) => (e.salesOrderItemId != null ? Number(e.salesOrderItemId) : null))
          .filter((n): n is number => n != null && Number.isFinite(n))
      ),
    ];
    const orderFields = [
      ...new Set(
        (v.entries || [])
          .filter((e) => e.salesOrderItemId == null && e.fieldName)
          .map((e) => String(e.fieldName))
      ),
    ];
    const fields = [
      ...new Set(
        (v.entries || [])
          .filter((e) => e.salesOrderItemId != null && e.fieldName)
          .map((e) => String(e.fieldName))
      ),
    ];
    onHighlightFields?.({ itemIds, fields, orderFields });
    onEntrySelect?.();
  };

  const lockedFieldCount = (v: SalesOrderHistoryVersion) =>
    (v.entries || []).filter((e) => {
      if (e.salesOrderItemId == null || !e.fieldName) return false;
      if (!lockedItemKeys?.has(String(e.salesOrderItemId))) return false;
      return e.fieldName === "quantity" || e.fieldName === "price" || e.fieldName === "markup_pct";
    }).length;

  const restorableFieldCount = (v: SalesOrderHistoryVersion) => {
    if (v.isRestore || (v.entries || []).every((entry) => entry.changeType === "restore")) {
      return 0;
    }
    if (v.alreadyRestored) {
      return 0;
    }
    let count = 0;
    for (const e of v.entries || []) {
      if (e.changeType === "add" && e.salesOrderItemId != null) {
        if (lockedItemKeys?.has(String(e.salesOrderItemId))) continue;
        count += 1;
        continue;
      }
      if (e.changeType === "remove") {
        const lineKey = e.salesOrderItemId != null ? String(e.salesOrderItemId) : null;
        if (lineKey && lockedItemKeys?.has(lineKey)) continue;
        if (e.oldValue) {
          try {
            const snap = JSON.parse(e.oldValue);
            if (!snap || (!snap.itemTitle && !snap.item_title && !e.itemTitle)) continue;
          } catch {
            continue;
          }
        }
        count += 1;
        continue;
      }
      if (e.changeType === "update" && e.fieldName) {
        if (e.salesOrderItemId == null) {
          if (e.fieldName === "shipped_status") continue;
          if (
            [
              "currency_code",
              "priority",
              "status",
              "payment_status",
              "payment_terms",
              "customer_po",
            ].includes(e.fieldName)
          ) {
            count += 1;
          }
          continue;
        }
        const lineKey = String(e.salesOrderItemId);
        if (
          lockedItemKeys?.has(lineKey) &&
          (e.fieldName === "quantity" || e.fieldName === "price" || e.fieldName === "markup_pct")
        ) {
          continue;
        }
        if (
          [
            "quantity",
            "price",
            "markup_pct",
            "lead_time",
            "itemTitle",
            "item_title",
            "itemSubtitle",
            "item_subtitle",
            "notes",
            "item_notes",
          ].includes(e.fieldName)
        ) {
          count += 1;
        }
      }
    }
    return count;
  };

  const handleRestore = (v: SalesOrderHistoryVersion, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (v.isRestore || (v.entries || []).every((entry) => entry.changeType === "restore")) {
      toast.error("This entry is already a restore record.");
      return;
    }
    if (v.alreadyRestored) {
      toast.error("This history entry has already been restored.");
      return;
    }
    const skipped = lockedFieldCount(v);
    const summary = (v.summaries || []).slice(0, 3).join("; ");
    const lockNote =
      skipped > 0
        ? ` ${skipped} quantity, price, or markup change${skipped === 1 ? "" : "s"} on lines that already have a job will stay as they are.`
        : "";
    showConfirmModal({
      title: "Restore this version to the form?",
      message: `${summary ? `${summary}. ` : ""}Previous values are loaded into the form only. Save the sales order to keep them.${lockNote}`,
      confirmText: "Restore to form",
      cancelText: "Cancel",
      type: "info",
      onConfirm: () => {
        void (async () => {
          setRestoring(v.versionGroupId);
          try {
            const applied = onRestoreDraft?.(v);
            if (applied === false) return;
            const res = await salesOrderService.markItemEditHistoryRestored(
              salesOrderId,
              v.versionGroupId
            );
            if (res?.versions) {
              setVersions(res.versions);
            } else {
              await load();
            }
            toast.success("Restored. Save the sales order to keep these values.", {
              id: "so-history-restore",
              duration: 5000,
            });
            onEntrySelect?.();
          } catch (err: any) {
            toast.error(err?.response?.data?.message || "Restored to form, but failed to log restore in history");
            await load();
          } finally {
            setRestoring(null);
          }
        })();
      },
    });
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between gap-2 px-5 py-3 shrink-0">
        <h3 className="text-sm font-semibold text-gray-900 m-0">Activity</h3>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as "newest" | "oldest")}
          className="text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white text-gray-700 focus:outline-none focus:border-[#A00000]"
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-6">
        {loading ? (
          <div className="py-16 flex justify-center text-gray-400">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
        ) : sorted.length === 0 ? (
          <div className="h-full min-h-[200px] flex flex-col items-center justify-center gap-2 text-center px-4">
            <History className="w-8 h-8 text-gray-300" />
            <p className="text-sm text-gray-400 m-0">No edits recorded yet</p>
            <p className="text-[12px] text-gray-300 m-0 max-w-[240px]">
              Quantity, price, lead time, and line changes will appear here.
            </p>
          </div>
        ) : (
          <ul className="space-y-3 m-0 p-0 list-none">
            {sorted.map((v) => {
              const isRestoreEntry =
                Boolean(v.isRestore) ||
                (v.entries || []).every((entry) => entry.changeType === "restore");
              const restorableCount = restorableFieldCount(v);
              const canRestore = !readOnly && !isRestoreEntry && !v.alreadyRestored && restorableCount > 0;
              const hasLockedFields = lockedFieldCount(v) > 0;
              return (
              <li
                key={v.versionGroupId}
                className={`rounded-xl border p-3.5 transition-colors ${
                  previewVersionId === v.versionGroupId
                    ? "border-amber-300 bg-amber-50/60 ring-1 ring-amber-200"
                    : isRestoreEntry || v.alreadyRestored
                      ? "border-amber-200 bg-amber-50/40"
                      : "border-gray-100 bg-[#fafafa]"
                }`}
              >
                <button
                  type="button"
                  className="w-full text-left"
                  onClick={() => handleSelect(v)}
                  title="Highlight changed fields on the items table"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex items-center gap-2 flex-wrap">
                      <p className="text-[13px] font-semibold text-gray-900 m-0">
                        {v.updatedBy || "Someone"}
                      </p>
                      {(isRestoreEntry || v.alreadyRestored) && (
                        <span className="inline-flex items-center rounded-full bg-amber-100 text-amber-800 border border-amber-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">
                          Restored
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-400 m-0 shrink-0">
                      {formatWhen(v.createdAt)}
                    </p>
                  </div>
                  <ul className="mt-2 space-y-1 m-0 p-0 list-none">
                    {(v.summaries || []).map((s, i) => (
                      <li
                        key={i}
                        className={`text-[12px] leading-snug ${
                          isRestoreEntry || v.alreadyRestored ? "text-amber-800" : "text-gray-600"
                        }`}
                      >
                        {s}
                      </li>
                    ))}
                  </ul>
                </button>
                {canRestore ? (
                  <>
                    <button
                      type="button"
                      disabled={restoring === v.versionGroupId}
                      onClick={(e) => handleRestore(v, e)}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#A00000]/20 bg-white px-3 py-1.5 text-[12px] font-semibold text-[#A00000] hover:bg-[#FFF5F5] disabled:opacity-50"
                    >
                      {restoring === v.versionGroupId ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5" />
                      )}
                      Restore to form
                    </button>
                    {hasLockedFields && (
                      <p className="mt-1.5 mb-0 text-[11px] text-amber-700">
                        Jobbed lines keep their quantity and price.
                      </p>
                    )}
                  </>
                ) : (
                  !isRestoreEntry &&
                  !v.alreadyRestored &&
                  hasLockedFields && (
                    <p className="mt-2 mb-0 text-[11px] text-amber-700 font-medium">
                      Jobbed lines keep their quantity and price (cannot be restored).
                    </p>
                  )
                )}
              </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
