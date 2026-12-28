import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { History, Loader2, RotateCcw } from "lucide-react";
import toast from "react-hot-toast";
import { api } from "../../lib/api";
import { AppSelect } from "../ui/app-combobox";
import { showConfirmModal } from "../ui/ConfirmModal";

export type RfqSnapshot = {
  scope: string;
  status: string;
  dueDate: string | null;
  items: any[];
  vendors: any[];
  internalNotes: string | null;
  attachments: any[];
  subject: string | null;
  message: string | null;
};

export type RfqHistoryVersion = {
  versionGroupId: string;
  createdAt: string;
  updatedBy: string | null;
  action: string;
  isRestore?: boolean;
  alreadyRestored?: boolean;
  summaries: string[];
  snapshot: RfqSnapshot;
};

type Props = {
  open: boolean;
  onClose: () => void;
  rfqId: number;
  onRestoreDraft?: (snapshot: RfqSnapshot) => boolean | void;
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

export const RfqEditHistoryDrawer: React.FC<Props> = ({
  open,
  onClose,
  rfqId,
  onRestoreDraft,
}) => {
  const [loading, setLoading] = useState(false);
  const [versions, setVersions] = useState<RfqHistoryVersion[]>([]);
  const [restoring, setRestoring] = useState<string | null>(null);
  const [sort, setSort] = useState<"newest" | "oldest">("newest");

  const load = useCallback(async () => {
    if (!rfqId) return;
    setLoading(true);
    try {
      const res = await api.get(`/api/purchase-order/rfqs/${rfqId}/edit-history`);
      setVersions(Array.isArray(res.data?.versions) ? res.data.versions : []);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to load edit history");
    } finally {
      setLoading(false);
    }
  }, [rfqId]);

  useEffect(() => {
    if (!open) return;
    void load();
  }, [open, load]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const sorted = useMemo(() => {
    const list = [...versions];
    list.sort((a, b) => {
      const ta = new Date(a.createdAt).getTime();
      const tb = new Date(b.createdAt).getTime();
      return sort === "newest" ? tb - ta : ta - tb;
    });
    return list;
  }, [versions, sort]);

  const handleRestore = (v: RfqHistoryVersion, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (v.isRestore || v.action === "restore") {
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
      message: `${summary ? `${summary}. ` : ""}Previous values are loaded into the form — save or wait for autosave to keep them.`,
      confirmText: "Restore to form",
      cancelText: "Cancel",
      type: "info",
      onConfirm: () => {
        void (async () => {
          setRestoring(v.versionGroupId);
          try {
            const applied = onRestoreDraft?.(v.snapshot);
            if (applied === false) return;
            const res = await api.post(
              `/api/purchase-order/rfqs/${rfqId}/edit-history/mark-restored`,
              { versionGroupId: v.versionGroupId }
            );
            if (Array.isArray(res.data?.versions)) {
              setVersions(res.data.versions);
            } else {
              await load();
            }
            toast.success("Restored to form.", {
              id: "rfq-history-restore",
              duration: 4000,
            });
            onClose();
          } catch (err: any) {
            toast.error(
              err?.response?.data?.message || "Restored to form, but failed to log restore in history"
            );
            await load();
          } finally {
            setRestoring(null);
          }
        })();
      },
    });
  };

  if (!open) return null;

  return createPortal(
    <>
      <div className="fixed inset-0 bg-black/20 z-[1000]" onClick={onClose} />
      <div className="fixed top-0 right-0 bottom-0 z-[1001] w-[400px] max-w-full bg-white shadow-[-8px_0_32px_rgba(0,0,0,0.08)] flex flex-col">
        <div className="px-5 py-4 border-b border-gray-100 flex items-start justify-between gap-3 shrink-0">
          <div>
            <h3 className="m-0 text-[15px] font-semibold text-gray-900">Edit history</h3>
            <p className="m-0 mt-1 text-[12px] text-gray-500 leading-snug">
              Restore loads the old values into the form — autosave or save the RFQ to keep them.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 w-8 h-8 rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700 cursor-pointer"
            aria-label="Close edit history"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col">
          <div className="flex items-center justify-between gap-2 px-5 py-3 shrink-0">
            <h3 className="text-sm font-semibold text-gray-900 m-0">Activity</h3>
            <AppSelect
              value={sort}
              onChange={(e) => setSort(e.target.value as "newest" | "oldest")}
              className="text-xs border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white text-gray-700 focus:outline-none focus:border-[#A00000]"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </AppSelect>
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
                  Status, due date, item, vendor, and note changes will appear here.
                </p>
              </div>
            ) : (
              <ul className="space-y-3 m-0 p-0 list-none">
                {sorted.map((v) => {
                  const isRestoreEntry = Boolean(v.isRestore) || v.action === "restore";
                  const canRestore =
                    Boolean(onRestoreDraft) &&
                    !isRestoreEntry &&
                    !v.alreadyRestored &&
                    v.action !== "create";
                  return (
                    <li
                      key={v.versionGroupId}
                      className={`rounded-xl border p-3.5 transition-colors ${
                        isRestoreEntry || v.alreadyRestored
                          ? "border-amber-200 bg-amber-50/40"
                          : "border-gray-100 bg-[#fafafa]"
                      }`}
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
                              isRestoreEntry || v.alreadyRestored
                                ? "text-amber-800"
                                : "text-gray-600"
                            }`}
                          >
                            {s}
                          </li>
                        ))}
                      </ul>
                      {canRestore && (
                        <button
                          type="button"
                          disabled={restoring === v.versionGroupId}
                          onClick={(e) => handleRestore(v, e)}
                          className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#A00000]/30 bg-white px-3 py-1 text-[11px] font-semibold text-[#A00000] hover:bg-[#A00000]/5 disabled:opacity-50 cursor-pointer"
                        >
                          {restoring === v.versionGroupId ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <RotateCcw className="w-3 h-3" />
                          )}
                          Restore to form
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </>,
    document.body
  );
};
