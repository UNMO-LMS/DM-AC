import React, { useState } from "react";
import { X } from "lucide-react";

export interface JobSelectionLineItem {
  id: number;
  item_title: string;
  quantity: number;
  is_subcontracted?: boolean;
  vendor_id?: number | null;
  production_due_date?: string | null;
}

interface Props {
  items: JobSelectionLineItem[];
  onConfirm: (selectedItemIds: number[]) => void;
  onSkip: () => void;
  onClose: () => void;
  /** When true, render inline on the sales order page (no modal overlay). */
  embedded?: boolean;
}

export const CreateJobsSelectionModal: React.FC<Props> = ({
  items,
  onConfirm,
  onSkip,
  onClose,
  embedded = false,
}) => {
  const isItemEligible = (item: JobSelectionLineItem) => {
    const hasDue = Boolean(item.production_due_date && String(item.production_due_date).trim());
    const needsVendor = Boolean(item.is_subcontracted);
    const hasVendor = Boolean(item.vendor_id);
    if (needsVendor && !hasVendor) return false;
    return hasDue;
  };

  const eligibleItems = items.filter(isItemEligible);

  const [selected, setSelected] = useState<Set<number>>(
    () => new Set(eligibleItems.map((i) => i.id))
  );

  const toggle = (item: JobSelectionLineItem) => {
    if (!isItemEligible(item)) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selected.size === eligibleItems.length) setSelected(new Set());
    else setSelected(new Set(eligibleItems.map((i) => i.id)));
  };

  const anyMissingDueDate = items.some((i) => !i.production_due_date || !String(i.production_due_date).trim());
  const anyMissingVendor = items.some((i) => i.is_subcontracted && !i.vendor_id);

  const inner = (
    <>
        <div
          className={`flex items-center justify-between border-b border-gray-100 ${
            embedded ? "so-inline-production-panel__header" : "px-6 py-5"
          }`}
        >
          <h3 className={embedded ? "q-card-title-lg m-0" : "text-[20px] font-bold text-gray-900 m-0"}>
            Create jobs for lines
          </h3>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-50">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className={embedded ? "so-inline-production-panel__body space-y-4" : "px-6 py-5 space-y-4"}>
          <p className="text-sm text-gray-700 m-0 leading-relaxed">
            Do you want to create Jobs for these items? Select which line items should have jobs created now.
            You can create jobs for the remaining items later.
          </p>

          {anyMissingDueDate && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 leading-relaxed">
              <strong>Note:</strong> Every item must have a <strong>Production Due Date</strong> before a job can be created. Items missing this date are disabled.
            </div>
          )}

          {anyMissingVendor && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 leading-relaxed">
              <strong>Note:</strong> Subcontract items must have a <strong>Vendor</strong> selected in the Pricing Canvas before a job can be created. Items missing a vendor are disabled.
            </div>
          )}

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={toggleAll}
              disabled={eligibleItems.length === 0}
              className="text-xs font-bold text-[#A00000] hover:underline disabled:opacity-50"
            >
              {selected.size === eligibleItems.length && eligibleItems.length > 0
                ? "Deselect all"
                : "Select all eligible"}
            </button>
            <span className="text-xs text-gray-500">
              {selected.size} of {eligibleItems.length} selected
            </span>
          </div>

          <div className="max-h-64 overflow-y-auto space-y-2 border border-gray-100 rounded-xl p-2">
            {items.map((item) => {
              const eligible = isItemEligible(item);
              const missingVendor = Boolean(item.is_subcontracted && !item.vendor_id);
              return (
                <label
                  key={item.id}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                    eligible
                      ? "hover:bg-gray-50 cursor-pointer"
                      : "bg-gray-50/70 opacity-75 cursor-not-allowed"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={selected.has(item.id)}
                    disabled={!eligible}
                    onChange={() => toggle(item)}
                    className="rounded"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-gray-900 m-0 truncate">{item.item_title}</p>
                      {!eligible ? (
                        missingVendor ? (
                          <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            Missing Vendor
                          </span>
                        ) : (
                          <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-[#A00000] border border-rose-200">
                            Missing Due Date
                          </span>
                        )
                      ) : (
                        <span className="shrink-0 text-[10px] text-gray-500">
                          Due: {item.production_due_date}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 m-0 mt-0.5">
                      Qty {item.quantity}
                      {item.is_subcontracted ? " · Sub-Contract" : ""}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        <div
          className={
            embedded
              ? "so-inline-production-panel__footer"
              : "flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 px-6 py-5 border-t border-gray-100"
          }
        >
          <button
            type="button"
            onClick={onSkip}
            className="px-5 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-full hover:bg-gray-50"
          >
            Not now
          </button>
          <button
            type="button"
            onClick={() => onConfirm(Array.from(selected))}
            disabled={selected.size === 0}
            className="px-6 py-2.5 text-sm font-medium text-white bg-[#A00000] rounded-full hover:bg-[#8A0000] disabled:opacity-50"
          >
            Create jobs ({selected.size})
          </button>
        </div>
    </>
  );

  if (embedded) {
    return (
      <div className="so-inline-production-panel q-quotation-card q-quotation-card--flush mb-4">{inner}</div>
    );
  }

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative bg-white rounded-[24px] shadow-lg w-full max-w-lg">{inner}</div>
    </div>
  );
};
