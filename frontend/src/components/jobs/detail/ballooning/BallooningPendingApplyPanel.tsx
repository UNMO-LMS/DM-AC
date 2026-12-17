import React from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";

export type PendingLinkPreview = {
  key: string;
  action: "link" | "add" | "rerun";
  rowId?: number;
  balloonRef: number;
  oldDimensionText: string;
  oldMin: string | null;
  oldMax: string | null;
  newDimensionText: string;
  newMin: string | null;
  newMax: string | null;
  method: "text_layer" | "ocr" | "manual";
  status: "ok" | "ambiguous" | "empty";
  needsBox?: boolean;
  clearConfirmed?: boolean;
};

type Props = {
  open: boolean;
  pending: PendingLinkPreview[];
  busy?: boolean;
  onClose: () => void;
  onCancelAll: () => void;
  onApply: () => void;
  onPatch: (key: string, patch: Partial<PendingLinkPreview>) => void;
  onRemove: (key: string) => void;
  onDrawBoxFor: (key: string) => void;
};

export const BallooningPendingApplyPanel: React.FC<Props> = ({
  open,
  pending,
  busy,
  onClose,
  onCancelAll,
  onApply,
  onPatch,
  onRemove,
  onDrawBoxFor,
}) => {
  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[500] flex items-end justify-center bg-black/40 p-4 sm:items-center"
      role="dialog"
      aria-modal
      data-testid="ballooning-pending-apply"
    >
      <div className="max-h-[85vh] w-full max-w-3xl overflow-hidden rounded-2xl border border-[#e6e1dd] bg-white shadow-xl dark:border-[#332e2c] dark:bg-[#1f1c1b]">
        <div className="flex items-center justify-between border-b border-[#e6e1dd] px-4 py-3 dark:border-[#332e2c]">
          <h2 className="text-sm font-semibold">Update measurements</h2>
          <button type="button" onClick={onClose} className="rounded p-1" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[55vh] overflow-y-auto p-4">
          {pending.length === 0 ? (
            <p className="text-sm text-[#756f6b]">No pending changes.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#e6e1dd] text-[#756f6b] dark:border-[#332e2c]">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-2">Action</th>
                  <th className="py-2 pr-2">Old</th>
                  <th className="py-2 pr-2">New</th>
                  <th className="py-2 pr-2">Method</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {pending.map((p) => (
                  <tr key={p.key} className="border-b border-[#f0ebe8] dark:border-[#2a2625]">
                    <td className="py-2 pr-2 font-bold text-[#A00000]">{p.balloonRef}</td>
                    <td className="py-2 pr-2 capitalize">{p.action}</td>
                    <td className="py-2 pr-2 align-top">
                      <div>{p.oldDimensionText || "—"}</div>
                      <div className="text-[#756f6b]">
                        {p.oldMin ?? "—"} … {p.oldMax ?? "—"}
                      </div>
                    </td>
                    <td className="py-2 pr-2 align-top">
                      {p.needsBox || p.status === "ambiguous" || p.status === "empty" ? (
                        <div className="space-y-1">
                          <p className="text-amber-800 dark:text-amber-200">
                            {p.status === "ambiguous"
                              ? "Ambiguous — draw a tighter box"
                              : "Could not read — draw a box or enter manually"}
                          </p>
                          <button
                            type="button"
                            className="text-[#A00000] underline"
                            onClick={() => onDrawBoxFor(p.key)}
                          >
                            Draw box
                          </button>
                          <input
                            className="mt-1 w-full rounded border border-[#e6e1dd] px-2 py-1 dark:border-[#332e2c] dark:bg-[#161413]"
                            value={p.newDimensionText}
                            placeholder="Manual value"
                            onChange={(e) =>
                              onPatch(p.key, {
                                newDimensionText: e.target.value,
                                method: "manual",
                                status: "ok",
                                needsBox: false,
                              })
                            }
                          />
                        </div>
                      ) : (
                        <>
                          <input
                            className="w-full rounded border border-[#e6e1dd] px-2 py-1 font-medium dark:border-[#332e2c] dark:bg-[#161413]"
                            value={p.newDimensionText}
                            onChange={(e) =>
                              onPatch(p.key, {
                                newDimensionText: e.target.value,
                                method: "manual",
                              })
                            }
                          />
                          <div className="mt-1 flex gap-1">
                            <input
                              className="w-20 rounded border border-[#e6e1dd] px-1 py-0.5 dark:border-[#332e2c] dark:bg-[#161413]"
                              value={p.newMin ?? ""}
                              placeholder="min"
                              onChange={(e) =>
                                onPatch(p.key, {
                                  newMin: e.target.value || null,
                                  method: "manual",
                                })
                              }
                            />
                            <input
                              className="w-20 rounded border border-[#e6e1dd] px-1 py-0.5 dark:border-[#332e2c] dark:bg-[#161413]"
                              value={p.newMax ?? ""}
                              placeholder="max"
                              onChange={(e) =>
                                onPatch(p.key, {
                                  newMax: e.target.value || null,
                                  method: "manual",
                                })
                              }
                            />
                          </div>
                        </>
                      )}
                      {p.oldDimensionText &&
                      p.newDimensionText &&
                      p.oldDimensionText !== p.newDimensionText &&
                      !p.clearConfirmed ? (
                        <label className="mt-2 flex items-start gap-1.5 text-[11px] text-amber-900 dark:text-amber-100">
                          <input
                            type="checkbox"
                            checked={Boolean(p.clearConfirmed)}
                            onChange={(e) => onPatch(p.key, { clearConfirmed: e.target.checked })}
                          />
                          Warn: replace existing inspection values for balloon {p.balloonRef}
                        </label>
                      ) : null}
                    </td>
                    <td className="py-2 pr-2">{p.method}</td>
                    <td className="py-2">
                      <button type="button" className="text-[#756f6b] underline" onClick={() => onRemove(p.key)}>
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-[#e6e1dd] px-4 py-3 dark:border-[#332e2c]">
          <button
            type="button"
            disabled={busy}
            onClick={onCancelAll}
            className="rounded-lg border border-[#e6e1dd] px-3 py-2 text-sm font-semibold dark:border-[#332e2c]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || pending.length === 0}
            onClick={onApply}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#A00000] px-3 py-2 text-sm font-semibold text-white disabled:opacity-40"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Apply
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
