import React, { useMemo, useState } from "react";
import { CheckCircle2, Loader2, Package } from "lucide-react";
import type { QuotationLineItem } from "../../types/quotation.types";
import { getPersistedQuotationItemId } from "../../lib/quotationLineItems";
import { QuotationLineItemTypeBadge } from "../../lib/quotationLineItemTypeBadge";

const ADDITIONAL_COST_SENTINEL = "__ADDITIONAL_COST__";

type Props = {
  items: QuotationLineItem[];
  /** When true, primary action is Create New Quotation (SO completed / remaining won). */
  createFollowUpMode?: boolean;
  busy?: boolean;
  onAcceptSelected?: (keys: string[]) => Promise<void>;
  onCreateFollowUpQuotation?: (keys: string[]) => Promise<void>;
};

export const QuotationPartialWonItemsPanel: React.FC<Props> = ({
  items,
  createFollowUpMode = false,
  busy = false,
  onAcceptSelected,
  onCreateFollowUpQuotation,
}) => {
  const lines = useMemo(
    () =>
      items.filter(
        (it) => !it.item_subtitle || it.item_subtitle !== ADDITIONAL_COST_SENTINEL
      ),
    [items]
  );

  const pending = useMemo(() => lines.filter((it) => it.isWon === false), [lines]);
  const completed = useMemo(() => lines.filter((it) => it.isWon !== false), [lines]);

  const [selected, setSelected] = useState<Record<string, boolean>>({});

  const pendingUnsaved = pending.filter((it) => getPersistedQuotationItemId(it) == null);

  const toggle = (key: string) => {
    setSelected((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Accept path persists new lines before SO transfer. Follow-up quotation still needs saved ids.
  const selectedKeys = pending
    .filter((it) => selected[it.key])
    .filter((it) => !createFollowUpMode || getPersistedQuotationItemId(it) != null)
    .map((it) => it.key);

  const runPrimary = async () => {
    if (!selectedKeys.length) return;
    if (createFollowUpMode) {
      await onCreateFollowUpQuotation?.(selectedKeys);
    } else {
      await onAcceptSelected?.(selectedKeys);
    }
    setSelected({});
  };

  return (
    <div
      className="rounded-[20px] border border-emerald-200 bg-gradient-to-br from-emerald-50/90 to-white p-4 shadow-sm"
      data-tutorial="q-partial-won-items"
    >
      <div className="flex items-start gap-2.5 mb-3">
        <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
          <Package className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h3 className="text-[13px] font-bold text-[#1c1c1e] m-0">Accept items</h3>
          <p className="text-[11px] text-[#6b6b70] m-0 mt-1 leading-relaxed">
            {createFollowUpMode ? (
              <>
                Quotation is <strong>Completed</strong> on the sales order. Select the{" "}
                <strong>pending</strong> items to create a <strong>new quotation</strong> for them
                (same customer, quantities, and prices).
              </>
            ) : (
              <>
                Quotation is <strong>Partially Won</strong>. Select the pending items to mark as{" "}
                <strong>Won</strong> and add them to the active sales order.
              </>
            )}
          </p>
        </div>
      </div>

      {completed.length > 0 ? (
        <div className="mb-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700 mb-1.5">
            Completed
          </p>
          <ul className="space-y-1.5">
            {completed.map((it) => (
              <li
                key={it.key}
                className="flex items-center gap-2.5 text-[12px] text-gray-900 bg-white border border-gray-200 rounded-xl px-3 py-2.5"
              >
                <span className="w-5 h-5 rounded-md bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </span>
                <span className="truncate font-medium min-w-0">{it.item_title || "Item"}</span>
                <QuotationLineItemTypeBadge item={it as any} />
                <span className="ml-auto text-[11px] text-emerald-800 shrink-0">
                  qty {it.quantity ?? 1}
                  {it.lead_time || it.leadTime
                    ? ` · ${String(it.lead_time || it.leadTime)}`
                    : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {pending.length > 0 ? (
        <div className="mb-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700 mb-1.5">
            Pending
          </p>
          <ul className="space-y-1.5 max-h-48 overflow-y-auto">
            {pending.map((it) => {
              const saved = getPersistedQuotationItemId(it) != null;
              const checked = selected[it.key] === true;
              const blocked = createFollowUpMode && !saved;
              return (
                <li key={it.key}>
                  <label
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 cursor-pointer transition-colors ${
                      blocked
                        ? "border-gray-200 bg-gray-50 opacity-70 cursor-not-allowed"
                        : checked
                          ? "border-emerald-400 bg-white ring-1 ring-emerald-200"
                          : "border-gray-200 bg-white hover:border-emerald-200"
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-emerald-600 rounded border-gray-300"
                      disabled={busy || blocked}
                      checked={checked}
                      onChange={() => !blocked && toggle(it.key)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="block text-[12px] font-semibold text-gray-900 truncate">
                          {it.item_title || "Item"}
                        </span>
                        <QuotationLineItemTypeBadge item={it as any} />
                      </span>
                      {!saved ? (
                        <span className="text-[10px] text-amber-800">
                          {createFollowUpMode
                            ? "Save quotation first"
                            : "New line — will save when accepted"}
                        </span>
                      ) : null}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p className="text-[12px] text-gray-500 mb-3">No pending lines — all items are completed.</p>
      )}

      {pendingUnsaved.length > 0 ? (
        <p className="text-[11px] text-amber-800 mb-2">
          {pendingUnsaved.length} new line(s) will be saved automatically when you accept them.
        </p>
      ) : null}

      <button
        type="button"
        disabled={busy || selectedKeys.length === 0}
        onClick={() => void runPrimary()}
        className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed text-white text-[13px] font-bold transition-colors shadow-sm"
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
        {createFollowUpMode
          ? `Create New Quotation${selectedKeys.length ? ` (${selectedKeys.length})` : ""}`
          : `Accept selected (${selectedKeys.length})`}
      </button>
    </div>
  );
};
