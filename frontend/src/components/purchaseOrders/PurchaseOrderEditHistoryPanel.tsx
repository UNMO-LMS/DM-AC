import React, { useCallback, useEffect, useMemo, useState } from "react";
import { History, Loader2, RotateCcw } from "lucide-react";
import toast from "react-hot-toast";
import { purchaseOrderService } from "../../api/purchaseOrderService";
import { showConfirmModal } from "../ui/ConfirmModal";

export type PurchaseOrderHistoryVersion = {
  versionGroupId: string;
  createdAt: string;
  updatedBy: string | null;
  isRestore?: boolean;
  alreadyRestored?: boolean;
  summaries: string[];
  entries: Array<{
    id: number;
    poItemId: number | null;
    itemTitle: string | null;
    changeType: string;
    fieldName: string | null;
    oldValue: string | null;
    newValue: string | null;
  }>;
};

type Props = {
  purchaseOrderId: number;
  onHighlightFields?: (payload: {
    itemIds: number[];
    fields: string[];
    orderFields: string[];
  }) => void;
  /** Apply version values to the form as draft; parent must save the PO to persist. Returns false if nothing applied. */
  onRestoreDraft?: (version: PurchaseOrderHistoryVersion) => boolean | void;
  onEntrySelect?: () => void;
  /** Fully received / locked — restore disabled. */
  restoreDisabled?: boolean;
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

export const PurchaseOrderEditHistoryPanel: React.FC<Props> = ({
  purchaseOrderId,
  onHighlightFields,
  onRestoreDraft,
  onEntrySelect,
  restoreDisabled,
}) => {
  const [loading, setLoading] = useState(false);
  const [versions, setVersions] = useState<PurchaseOrderHistoryVersion[]>([]);
  const [restoring, setRestoring] = useState<string | null>(null);
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const [previewVersionId, setPreviewVersionId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await purchaseOrderService.getItemEditHistory(purchaseOrderId);
      setVersions(res.versions || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to load edit history");
    } finally {
      setLoading(false);
    }
  }, [purchaseOrderId]);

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

  const handleSelect = (v: PurchaseOrderHistoryVersion) => {
    setPreviewVersionId(v.versionGroupId);
    const itemIds = [
      ...new Set(
        (v.entries || [])
          .map((e) => (e.poItemId != null ? Number(e.poItemId) : null))
          .filter((n): n is number => n != null && Number.isFinite(n))
      ),
    ];
    const orderFields = [
      ...new Set(
        (v.entries || [])
          .filter((e) => e.poItemId == null && e.fieldName)
          .map((e) => String(e.fieldName))
      ),
    ];
    const fields = [
      ...new Set(
        (v.entries || [])
          .filter((e) => e.poItemId != null && e.fieldName)
          .map((e) => String(e.fieldName))
      ),
    ];
    onHighlightFields?.({ itemIds, fields, orderFields });
    onEntrySelect?.();
  };

  const restorableFieldCount = (v: PurchaseOrderHistoryVersion) => {
    if (restoreDisabled) return 0;
    if (v.isRestore || (v.entries || []).every((entry) => entry.changeType === "restore")) {
      return 0;
    }
    if (v.alreadyRestored) {
      return 0;
    }
    let count = 0;
    for (const e of v.entries || []) {
      if (e.changeType === "add" && e.poItemId != null) {
        count += 1;
        continue;
      }
      if (e.changeType === "remove") {
        if (e.oldValue) {
          try {
            const snap = JSON.parse(e.oldValue);
            if (!snap || (!snap.itemDescription && !snap.itemNumber && !e.itemTitle)) continue;
          } catch {
            continue;
          }
        }
        count += 1;
        continue;
      }
      if (e.changeType === "update" && e.fieldName) {
        if (e.poItemId == null) {
          if (
            [
              "currency_code",
              "priority",
              "status",
              "payment_terms",
              "po_type",
              "shipping_method",
              "notes_to_vendor",
              "point_of_contact",
              "lead_time_days",
            ].includes(e.fieldName)
          ) {
            count += 1;
          }
          continue;
        }
        if (
          [
            "orderQuantity",
            "quantity",
            "unitPrice",
            "price",
            "pieces",
            "itemDescription",
            "itemNotes",
            "accountingCode",
            "expectedReceiveDate",
          ].includes(e.fieldName)
        ) {
          count += 1;
        }
      }
    }
    return count;
  };

  const handleRestore = (v: PurchaseOrderHistoryVersion, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (restoreDisabled) {
      toast.error("This purchase order is fully received and locked. Restore is not available.");
      return;
    }
    if (v.isRestore || (v.entries || []).every((entry) => entry.changeType === "restore")) {
      toast.error("This entry is already a restore record.");
      return;
    }
    if (v.alreadyRestored) {
      toast.error("This history entry has already been restored.");
      return;
    }
    const summary = (v.summaries || []).slice(0, 3).join("; ");
    showConfirmModal({
      title: "Restore this version to the form?",
      message: `${summary ? `${summary}. ` : ""}Previous values are loaded into the form only. Save (or wait for autosave) to keep them.`,
      confirmText: "Restore to form",
      cancelText: "Cancel",
      type: "info",
      onConfirm: () => {
        void (async () => {
          setRestoring(v.versionGroupId);
          try {
            const applied = onRestoreDraft?.(v);
            if (applied === false) return;
            const res = await purchaseOrderService.markItemEditHistoryRestored(
              purchaseOrderId,
              v.versionGroupId
            );
            if (res?.versions) {
              setVersions(res.versions);
            } else {
              await load();
            }
            toast.success("Restored. Save the purchase order to keep these values.", {
              id: "po-history-restore",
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
              Quantity, price, status, and line changes will appear here after autosave.
            </p>
          </div>
        ) : (
          <>
            {restoreDisabled && (
              <div className="mb-3 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium">
                This purchase order is locked. Historical versions cannot be restored.
              </div>
            )}
            <ul className="space-y-3 m-0 p-0 list-none">
              {sorted.map((v) => {
                const isRestoreEntry =
                  Boolean(v.isRestore) ||
                  (v.entries || []).every((entry) => entry.changeType === "restore");
                const restorableCount = restorableFieldCount(v);
                const canRestore =
                  !restoreDisabled && !isRestoreEntry && !v.alreadyRestored && restorableCount > 0;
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
                  title="Highlight changed fields on the form"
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
                    <p className="text-[11px] text-gray-400 m-0 whitespace-nowrap">
                      {formatWhen(String(v.createdAt))}
                    </p>
                  </div>
                  <ul className="mt-2 space-y-1 m-0 p-0 list-none">
                    {(v.summaries || []).slice(0, 4).map((s, i) => (
                      <li
                        key={i}
                        className={`text-[12px] leading-snug ${
                          isRestoreEntry || v.alreadyRestored ? "text-amber-800" : "text-gray-600"
                        }`}
                      >
                        {s}
                      </li>
                    ))}
                    {(v.summaries || []).length > 4 ? (
                      <li className="text-[11px] text-gray-400">
                        +{(v.summaries || []).length - 4} more
                      </li>
                    ) : null}
                  </ul>
                </button>
                {canRestore && (
                <div className="mt-3 flex justify-end">
                  <button
                    type="button"
                    disabled={Boolean(restoring) || restoreDisabled}
                    onClick={(e) => handleRestore(v, e)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[#A00000] bg-white border border-[#A00000]/25 hover:bg-red-50 disabled:opacity-40"
                  >
                    {restoring === v.versionGroupId ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="w-3.5 h-3.5" />
                    )}
                    Restore to form
                  </button>
                </div>
                )}
              </li>
              );
            })}
          </ul>
          </>
        )}
      </div>
    </div>
  );
};
