import React from "react";
import type { GrnItemDraft } from "../../types/goodsReceipt.types";
import { grnLineHasAcceptRejectDetail, grnLinePendingQty, grnLineRejectedQty } from "../../lib/grnFormUtils";

import { GrnLedgerFooter, GrnLedgerHead, useGrnLedger } from "./GrnLedger";
import { GrnSelectField } from "./GrnSelectField";

const QUALITY_OPTIONS = ["Good", "Damaged", "Rejected", "Partial"];

interface Props {
  items: GrnItemDraft[];
  onChange: (items: GrnItemDraft[]) => void;
  readOnly?: boolean;
  /** When true, Expected By stays editable even if the rest of the row is read-only (view GRN with pending acceptance). */
  allowExpectedDateEdit?: boolean;
  /** When true, received qty is prefilled to the open line qty and cannot be edited. */
  lockReceivedQty?: boolean;
  /** Responsive display mode: "table" (default) or "cards" (for right rail panels matching Figma). */
  layout?: "table" | "cards";
  /** Transaction Ledger style table (sorting + pager). */
  ledger?: boolean;
}

export const GrnItemsEditor: React.FC<Props> = ({
  items,
  onChange,
  readOnly = false,
  allowExpectedDateEdit = false,
  lockReceivedQty = false,
  layout = "table",
  ledger = false,
}) => {
  const grid = useGrnLedger(items, ledger);
  const showPrevReceived = items.some((it) => (it.previousReceivedQty ?? 0) > 0);
  const showAcceptRejectCols = readOnly
    ? items.some((it) => grnLineHasAcceptRejectDetail(it))
    : items.some((it) => Number(it.receivedQty) > 0);

  const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
  /** Sirf digits lo; "01" -> 1, khali -> 0 */
  const parseQtyInput = (raw: string): number => Number(String(raw ?? "").replace(/\D/g, "")) || 0;

  const updateItem = (idx: number, patch: Partial<GrnItemDraft>) => {
    // View mode can still edit Expected By when allowExpectedDateEdit is set.
    if (readOnly) {
      const keys = Object.keys(patch);
      const onlyExpectedDate =
        allowExpectedDateEdit &&
        keys.length > 0 &&
        keys.every((k) => k === "expectedRemainingDate");
      if (!onlyExpectedDate) return;
    }
    const next = items.map((it, i) => (i === idx ? { ...it, ...patch } : it));
    onChange(next);
  };

  const receivedQtyLocked = (item: GrnItemDraft) => readOnly || lockReceivedQty || Boolean(item.receivedQtyLocked);

  const updateReceivedQty = (idx: number, received: number) => {
    if (receivedQtyLocked(items[idx])) return;
    const item = items[idx];
    const maxReceive = Math.max(0, Number(item.orderedQty) || 0);
    const normalizedReceived = clamp(received, 0, maxReceive);

    const existingRejected = Math.max(0, Number(item.rejectedQty) || 0);
    const nextRejected = Math.min(existingRejected, normalizedReceived);
    const nextAccepted = Math.max(0, normalizedReceived - nextRejected);

    const draftAfter = {
      ...item,
      receivedQty: normalizedReceived,
      acceptedQty: nextAccepted,
      rejectedQty: nextRejected,
    };
    const pendingAfter = grnLinePendingQty(draftAfter);

    const patch: Partial<GrnItemDraft> = {
      receivedQty: normalizedReceived,
      expectedRemainingDate: pendingAfter <= 0 ? "" : item.expectedRemainingDate,
      acceptedQty: nextAccepted,
      rejectedQty: nextRejected,
    };

    updateItem(idx, patch);
  };

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 p-8 text-center text-sm text-gray-500">
        No line items loaded. Select a purchase order with pending quantities to receive goods.
      </div>
    );
  }

  if (layout === "cards") {
    return (
      <div className="space-y-3">
        {items.map((item, idx) => {
          const pending = grnLinePendingQty(item);
          const displayRejected = grnLineRejectedQty(
            item.receivedQty,
            item.acceptedQty,
            item.rejectedQty
          );
          const expectedDateEditable =
            pending > 0 && (readOnly ? allowExpectedDateEdit : true);
          const qtyLocked = receivedQtyLocked(item);

          return (
            <div
              key={`${item.poItemId}-${idx}`}
              className="rounded-xl border border-gray-200 bg-white p-3 space-y-2.5 shadow-2xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h5 className="text-xs font-bold text-gray-900 truncate m-0">{item.itemLabel}</h5>
                  <p className="text-[11px] text-gray-500 m-0 mt-0.5">
                    {(item.previousReceivedQty ?? 0) > 0 ? `Previous: ${item.previousReceivedQty} · ` : ""}
                    Ordered: {item.poOrderedQty ?? item.orderedQty}
                  </p>
                </div>
                <div className="shrink-0 flex items-center gap-1.5">
                  <span className="text-[10px] font-semibold text-gray-500 uppercase">Quality</span>
                  <select
                    value={item.qualityStatus || "Good"}
                    disabled={readOnly}
                    onChange={(e) => updateItem(idx, { qualityStatus: e.target.value })}
                    className="text-xs rounded border border-gray-200 px-2 py-0.5 bg-white focus:outline-none focus:border-[#A00000]"
                  >
                    {QUALITY_OPTIONS.map((q) => (
                      <option key={q} value={q}>{q}</option>
                    ))}
                  </select>
                </div>
              </div>

              {!readOnly && !qtyLocked ? (
                <p className="text-[10px] text-gray-500 m-0">
                  Enter <span className="font-semibold text-gray-700">Received</span> for this delivery (can be less
                  than ordered). Adjust <span className="font-semibold text-gray-700">Accepted</span> /{" "}
                  <span className="font-semibold text-gray-700">Rejected</span> if quality differs.
                </p>
              ) : null}

              {/* 4-Box Metric Grid */}
              <div className="grid grid-cols-4 gap-1.5 text-center">
                <div
                  className={`rounded-lg p-1.5 ${
                    qtyLocked
                      ? "bg-gray-50 border border-gray-200"
                      : "bg-white border border-[#A00000]/25 ring-1 ring-[#A00000]/10"
                  }`}
                >
                  <span className="block text-[9px] font-bold uppercase text-gray-500">Received</span>
                  <input
                    type="number"
                    min={0}
                    max={item.orderedQty}
                    disabled={qtyLocked}
                    title={
                      qtyLocked
                        ? "Received quantity cannot be changed once this line is completely received"
                        : "Units delivered on this receipt (max = still open on PO)"
                    }
                    value={item.receivedQty}
                    onChange={(e) => updateReceivedQty(idx, Math.max(0, Number(e.target.value) || 0))}
                    onFocus={(e) => e.target.select()}
                    className={`w-full text-center text-xs font-bold outline-none rounded py-0.5 ${
                      qtyLocked
                        ? "bg-transparent border-0 text-gray-600 cursor-default"
                        : "bg-white border border-gray-200 focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000]/20"
                    }`}
                  />
                </div>
                <div className="rounded-lg bg-gray-50 border border-gray-200 p-1.5">
                  <span className="block text-[9px] font-bold uppercase text-gray-500">Pending</span>
                  <span className={`block text-xs font-bold ${pending > 0 ? "text-amber-600" : "text-emerald-600"}`}>
                    {pending}
                  </span>
                </div>
                <div className="rounded-lg bg-gray-50 border border-gray-200 p-1.5">
                  <span className="block text-[9px] font-bold uppercase text-gray-500">Accepted</span>
                  {!readOnly && Number(item.receivedQty) > 0 ? (
                    <input
                      type="text"
                      inputMode="numeric"
                      min={0}
                      max={item.receivedQty}
                      value={item.acceptedQty ?? 0}
                      onChange={(e) => {
                        const accepted = clamp(parseQtyInput(e.target.value), 0, item.receivedQty);
                        const rejected = Math.max(0, item.receivedQty - accepted);
                        updateItem(idx, {
                          acceptedQty: accepted,
                          rejectedQty: rejected,
                          expectedRemainingDate:
                            grnLinePendingQty({ ...item, acceptedQty: accepted, rejectedQty: rejected }) <= 0
                              ? ""
                              : item.expectedRemainingDate,
                        });
                      }}
                      onFocus={(e) => e.target.select()}
                      className="w-full text-center text-xs font-bold text-emerald-800 bg-white border border-gray-200 rounded py-0.5 outline-none focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000]/20"
                    />
                  ) : (
                    <span className="block text-xs font-bold text-gray-900">{item.acceptedQty ?? item.receivedQty}</span>
                  )}
                </div>
                <div className="rounded-lg bg-gray-50 border border-gray-200 p-1.5">
                  <span className="block text-[9px] font-bold uppercase text-gray-500">Rejected</span>
                  {!readOnly && Number(item.receivedQty) > 0 ? (
                    <input
                      type="text"
                      inputMode="numeric"
                      min={0}
                      max={item.receivedQty}
                      value={item.rejectedQty ?? 0}
                      onChange={(e) => {
                        const rejected = clamp(parseQtyInput(e.target.value), 0, item.receivedQty);
                        const accepted = Math.max(0, item.receivedQty - rejected);
                        updateItem(idx, {
                          rejectedQty: rejected,
                          acceptedQty: accepted,
                          expectedRemainingDate:
                            grnLinePendingQty({ ...item, acceptedQty: accepted, rejectedQty: rejected }) <= 0
                              ? ""
                              : item.expectedRemainingDate,
                        });
                      }}
                      onFocus={(e) => e.target.select()}
                      className="w-full text-center text-xs font-bold text-red-700 bg-white border border-gray-200 rounded py-0.5 outline-none focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000]/20"
                    />
                  ) : (
                    <span className="block text-xs font-bold text-red-600">{displayRejected}</span>
                  )}
                </div>
              </div>

              {/* Expected date & Notes row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="block text-[10px] font-semibold text-gray-500 uppercase mb-0.5">Expected By</label>
                  <input
                    type="date"
                    disabled={!expectedDateEditable}
                    value={item.expectedRemainingDate ? String(item.expectedRemainingDate).slice(0, 10) : ""}
                    onChange={(e) => updateItem(idx, { expectedRemainingDate: e.target.value })}
                    className="w-full text-xs rounded border border-gray-200 px-2 py-1 bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-gray-500 uppercase mb-0.5">Notes</label>
                  <input
                    type="text"
                    disabled={readOnly}
                    placeholder="Issue notes"
                    value={item.issueNotes || ""}
                    onChange={(e) => updateItem(idx, { issueNotes: e.target.value })}
                    className="w-full text-xs rounded border border-gray-200 px-2 py-1 bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  const inputBase = (extra: string) =>
    `w-20 rounded-lg border px-2 py-1 text-right text-sm focus:outline-none ${extra}`;

  return (
    <div className={ledger ? "" : "rounded-xl border border-gray-200"}>
      <div className="overflow-x-auto">
      <table className={`min-w-full text-sm ${ledger ? "[&_td]:border-r [&_td]:border-slate-200 [&_td:last-child]:border-r-0 [&_td_input]:h-9" : ""}`}>
        {ledger ? (
          <GrnLedgerHead ledger={grid} showPrev={showPrevReceived} showAccept={showAcceptRejectCols} />
        ) : (
        <thead>
          <tr className="bg-gray-50 border-b border-gray-200">
            <th className="px-3 py-2.5 text-left text-xs font-bold uppercase text-gray-500">Item</th>
            {showPrevReceived ? (
              <th className="px-3 py-2.5 text-right text-xs font-bold uppercase text-gray-500 w-20">Prev.</th>
            ) : null}
            <th className="px-3 py-2.5 text-right text-xs font-bold uppercase text-gray-500 w-20">Ordered</th>
            <th className="px-3 py-2.5 text-right text-xs font-bold uppercase text-gray-500 w-24">Received</th>
            <th className="px-3 py-2.5 text-right text-xs font-bold uppercase text-gray-500 w-20">Pending</th>
            {showAcceptRejectCols ? (
              <>
                <th className="px-3 py-2.5 text-right text-xs font-bold uppercase text-gray-500 w-24 transition-opacity duration-300">
                  Accepted
                </th>
                <th className="px-3 py-2.5 text-right text-xs font-bold uppercase text-gray-500 w-24 transition-opacity duration-300">
                  Rejected
                </th>
              </>
            ) : null}
            <th className="px-3 py-2.5 text-left text-xs font-bold uppercase text-gray-500 w-28">Quality</th>
            <th className="px-3 py-2.5 text-left text-xs font-bold uppercase text-gray-500 w-36">Expected By</th>
            <th className="px-3 py-2.5 text-left text-xs font-bold uppercase text-gray-500 min-w-[140px]">Notes</th>
          </tr>
        </thead>
        )}
        <tbody className="divide-y divide-gray-100">
          {grid.viewRows.map(({ item, idx }) => {
            const pending = grnLinePendingQty(item);
            const displayRejected = grnLineRejectedQty(
              item.receivedQty,
              item.acceptedQty,
              item.rejectedQty
            );
            const expectedDateEditable =
              pending > 0 && (readOnly ? allowExpectedDateEdit : true);
            const dateLocked = !expectedDateEditable;
            const showAcceptReject = readOnly
              ? grnLineHasAcceptRejectDetail(item)
              : Number(item.receivedQty) > 0;
            const qtyLocked = receivedQtyLocked(item);

            return (
              <tr key={`${item.poItemId}-${idx}`} className={ledger ? "hover:bg-slate-50" : "bg-white"}>
                <td className="px-3 py-3 font-semibold text-gray-900">
                  <div>{item.itemLabel}</div>
                  {item.poOrderedQty != null && item.poOrderedQty !== item.orderedQty ? (
                    <div className="text-[10px] font-medium text-gray-500 mt-0.5">
                      PO qty: {item.poOrderedQty}
                    </div>
                  ) : null}
                </td>
                {showPrevReceived ? (
                  <td className="px-3 py-3 text-right text-gray-500">{item.previousReceivedQty ?? 0}</td>
                ) : null}
                <td className="px-3 py-3 text-right text-gray-600">
                  {item.poOrderedQty ?? item.orderedQty}
                </td>
                <td className="px-3 py-3 text-right">
                  <input
                    type="number"
                    min={0}
                    max={item.orderedQty}
                    disabled={qtyLocked}
                    title={qtyLocked ? "Received quantity cannot be changed once this line is completely received" : undefined}
                    className={inputBase(
                      qtyLocked
                        ? "border-gray-100 bg-gray-50 text-gray-600 cursor-default font-semibold"
                        : "border-gray-200 focus:border-[#A00000] font-semibold"
                    )}
                    value={item.receivedQty}
                    onChange={(e) => updateReceivedQty(idx, Math.max(0, Number(e.target.value) || 0))}
                  />
                </td>
                <td className="px-3 py-3 text-right">
                  <span
                    className={`text-sm font-semibold ${pending > 0 ? "text-amber-600" : "text-emerald-600"}`}
                    title="Still open on the PO after this receipt (not the same as Rejected on a prior GRN)"
                  >
                    {pending}
                  </span>
                </td>
                {showAcceptRejectCols ? (
                  <>
                    <td className="px-3 py-3 text-right">
                      <div
                        className={`transition-all duration-300 ease-out origin-top ${showAcceptReject
                            ? "opacity-100 max-h-12 translate-y-0"
                            : "opacity-0 max-h-0 overflow-hidden -translate-y-1 pointer-events-none"
                          }`}
                      >
                        {showAcceptReject ? (
                          <input
                            type="text"
                            inputMode="numeric"
                            min={0}
                            max={item.receivedQty}
                            disabled={readOnly}
                            className={inputBase(
                              readOnly
                                ? "border-gray-100 bg-gray-50 cursor-default text-green-700"
                                : "border-gray-200 focus:border-[#A00000] text-green-700"
                            )}
                            value={item.acceptedQty}
                            onChange={(e) => {
                              const accepted = clamp(parseQtyInput(e.target.value), 0, item.receivedQty);
                        const rejected = Math.max(0, item.receivedQty - accepted);
                              updateItem(idx, {
                                acceptedQty: accepted,
                                rejectedQty: rejected,
                                expectedRemainingDate:
                                  grnLinePendingQty({ ...item, acceptedQty: accepted, rejectedQty: rejected }) <= 0
                                    ? ""
                                    : item.expectedRemainingDate,
                              });
                            }}
                          />
                        ) : (
                          <span className="text-gray-300">—</span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div
                        className={`transition-all duration-300 ease-out origin-top ${showAcceptReject
                            ? "opacity-100 max-h-12 translate-y-0"
                            : "opacity-0 max-h-0 overflow-hidden -translate-y-1 pointer-events-none"
                          }`}
                      >
                        {showAcceptReject ? (
                          <input
                            type="text"
                            inputMode="numeric"
                            min={0}
                            max={item.receivedQty}
                            disabled={readOnly}
                            className={inputBase(
                              readOnly
                                ? "border-gray-100 bg-gray-50 cursor-default text-red-600"
                                : "border-gray-200 focus:border-[#A00000] text-red-600"
                            )}
                            value={readOnly ? displayRejected : item.rejectedQty}
                            onChange={(e) => {
                              const rejected = clamp(parseQtyInput(e.target.value), 0, item.receivedQty);
                        const accepted = Math.max(0, item.receivedQty - rejected);
                              updateItem(idx, {
                                rejectedQty: rejected,
                                acceptedQty: accepted,
                                expectedRemainingDate:
                                  grnLinePendingQty({ ...item, acceptedQty: accepted, rejectedQty: rejected }) <= 0
                                    ? ""
                                    : item.expectedRemainingDate,
                              });
                            }}
                          />
                        ) : (
                          <span className="text-gray-300">—</span>
                        )}
                      </div>
                    </td>
                  </>
                ) : null}
                <td className="px-3 py-3">
                  {ledger ? (
                    <GrnSelectField
                      compact
                      ariaLabel="Quality"
                      disabled={readOnly}
                      value={item.qualityStatus || "Good"}
                      options={QUALITY_OPTIONS.map((q) => ({ value: q, label: q }))}
                      onChange={(v) => updateItem(idx, { qualityStatus: v })}
                    />
                  ) : (
                  <select
                    disabled={readOnly}
                    className={`w-full rounded-lg border px-2 py-1.5 text-sm focus:outline-none ${readOnly
                        ? "border-gray-100 bg-gray-50 text-gray-600 cursor-default"
                        : "border-gray-200 focus:border-[#A00000]"
                      }`}
                    value={item.qualityStatus}
                    onChange={(e) => updateItem(idx, { qualityStatus: e.target.value })}
                  >
                    {QUALITY_OPTIONS.map((q) => (
                      <option key={q} value={q}>
                        {q}
                      </option>
                    ))}
                  </select>
                  )}
                </td>
                <td className="px-3 py-3">
                  <input
                    type="date"
                    disabled={!expectedDateEditable}
                    title={
                      dateLocked
                        ? item.id == null
                          ? "Expected By is needed when quantity is still pending (short shipment or rejected / not accepted on this delivery)"
                          : "Not needed when all quantity is accepted on the PO"
                        : "Expected date for quantity still open on the PO after this receipt"
                    }
                    className={`w-full rounded-lg border px-2 py-1.5 text-sm focus:outline-none ${expectedDateEditable
                        ? "border-amber-200 bg-white text-gray-900 focus:border-[#A00000]"
                        : readOnly || dateLocked
                          ? "border-gray-100 bg-gray-50 text-gray-400 cursor-not-allowed"
                          : "border-gray-200 focus:border-[#A00000]"
                      }`}
                    value={/^\d{4}-\d{2}-\d{2}$/.test(item.expectedRemainingDate || "") ? item.expectedRemainingDate : ""}
                    onChange={(e) => updateItem(idx, { expectedRemainingDate: e.target.value })}
                  />
                </td>
                <td className="px-3 py-3">
                  <input
                    type="text"
                    disabled={readOnly}
                    className={`w-full rounded-lg border px-2 py-1.5 text-sm focus:outline-none ${readOnly
                        ? "border-gray-100 bg-gray-50 text-gray-600 cursor-default"
                        : "border-gray-200 focus:border-[#A00000]"
                      }`}
                    placeholder="Issue notes"
                    value={item.issueNotes}
                    onChange={(e) => updateItem(idx, { issueNotes: e.target.value })}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
      {ledger ? <GrnLedgerFooter ledger={grid} /> : null}
    </div>
  );
};
