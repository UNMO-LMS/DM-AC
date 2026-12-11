import React from "react";
import { Package } from "lucide-react";
import toast from "react-hot-toast";

export type BomComponentOption = {
  componentItemId: number;
  componentItem?: {
    itemName?: string;
    itemNumber?: string;
    itemDescription?: string;
  };
  componentName?: string;
  name?: string;
  partNumber?: string;
  itemNumber?: string;
  quantityPerUnit?: number;
  quantity?: number;
  totalDemand?: number;
  unitOfMeasure?: string | null;
};

type Props = {
  components: BomComponentOption[];
  selectedIds: number[];
  onChange?: (nextIds: number[]) => void;
  readOnly?: boolean;
  className?: string;
};

export const FreeIssueBomSelector: React.FC<Props> = ({
  components,
  selectedIds,
  onChange,
  readOnly = false,
  className = "",
}) => {
  if (!components || components.length === 0) return null;

  const allIds = components.map((c) => c.componentItemId);
  const selectedCount = selectedIds.length;
  const totalCount = components.length;
  const isAllSelected = totalCount > 0 && selectedCount === totalCount;

  const handleToggle = (id: number) => {
    if (readOnly || !onChange) return;
    if (selectedIds.includes(id)) {
      if (selectedIds.length <= 1) {
        toast.error("Select at least one free-issue BOM component.");
        return;
      }
      onChange(selectedIds.filter((x) => x !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  const handleSelectAll = (e: React.MouseEvent) => {
    e.preventDefault();
    if (readOnly || !onChange) return;
    onChange(allIds);
  };

  const handleClearAll = (e: React.MouseEvent) => {
    e.preventDefault();
    if (readOnly || !onChange) return;
    // Free-issue lines must keep at least one BOM component selected.
    toast.error("Select at least one free-issue BOM component.");
  };

  // Heal empty selection when free-issue BOM components exist (e.g. older drafts).
  React.useEffect(() => {
    if (readOnly || !onChange) return;
    if (components.length === 0) return;
    if (selectedIds.length > 0) return;
    onChange(allIds);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only heal empty → all once when empty
  }, [components.length, selectedIds.length, readOnly]);

  return (
    <div
      className={`rounded-lg border border-amber-200/90 bg-amber-50/50 p-3 transition-colors ${className}`}
    >
      <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
        <div className="flex items-center gap-1.5 min-w-0">
          <Package className="w-3.5 h-3.5 text-amber-700 shrink-0" />
          <span className="text-[12px] font-semibold text-amber-950">
            Customer-Supplied BOM Components
          </span>
          <span className="text-[11px] font-medium text-amber-800 bg-amber-100 border border-amber-200/80 rounded-full px-2 py-0.5 shrink-0">
            {selectedCount} of {totalCount} selected
          </span>
        </div>

        {!readOnly && onChange && (
          <div className="flex items-center gap-2 text-[11px]">
            <button
              type="button"
              onClick={handleSelectAll}
              disabled={isAllSelected}
              className="font-medium text-amber-900 hover:text-amber-950 underline disabled:opacity-40 disabled:no-underline"
            >
              Select all
            </button>
            <span className="text-amber-300">|</span>
            <button
              type="button"
              onClick={handleClearAll}
              disabled={selectedCount <= 1}
              title="At least one free-issue BOM component must remain selected"
              className="font-medium text-amber-900 hover:text-amber-950 underline disabled:opacity-40 disabled:no-underline"
            >
              Deselect all
            </button>
          </div>
        )}
      </div>

      <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
        {components.map((comp) => {
          const id = comp.componentItemId;
          const isSelected = selectedIds.includes(id);
          const name =
            comp.componentItem?.itemName ||
            comp.componentName ||
            comp.name ||
            `Component #${id}`;
          const code =
            comp.componentItem?.itemNumber ||
            comp.partNumber ||
            comp.itemNumber ||
            null;
          const qty =
            comp.quantityPerUnit ?? comp.quantity ?? comp.totalDemand ?? 1;

          return (
            <label
              key={id}
              className={`flex items-start gap-2.5 p-2 rounded-md border text-left text-xs transition-colors ${
                readOnly
                  ? isSelected
                    ? "bg-white border-amber-300/80 shadow-sm"
                    : "bg-white/40 border-gray-200 text-gray-400 opacity-60"
                  : isSelected
                    ? "bg-white border-amber-400 shadow-sm cursor-pointer"
                    : "bg-white/70 border-amber-200/60 hover:bg-white text-gray-600 cursor-pointer"
              }`}
            >
              <input
                type="checkbox"
                checked={isSelected}
                disabled={readOnly || (isSelected && selectedCount <= 1)}
                onChange={() => handleToggle(id)}
                title={
                  isSelected && selectedCount <= 1
                    ? "At least one free-issue BOM component must remain selected"
                    : undefined
                }
                className="mt-0.5 rounded border-gray-300 text-[#a00000] focus:ring-[#a00000] h-3.5 w-3.5 shrink-0"
              />
              <div className="min-w-0 flex-1 leading-snug">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-semibold text-gray-900 truncate m-0 text-[12px]">{name}</p>
                  <span className="text-[11px] font-medium text-gray-600 shrink-0">
                    Qty: {qty}
                  </span>
                </div>
                {code && (
                  <p className="text-[11px] text-gray-500 font-mono truncate m-0">{code}</p>
                )}
              </div>
            </label>
          );
        })}
      </div>
    </div>
  );
};
