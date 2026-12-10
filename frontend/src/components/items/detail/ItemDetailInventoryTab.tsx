import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { itemService } from "../../../api/itemService";
import { inventoryV2GroupService } from "../../../api/inventoryV2GroupService";
import { formatItemDate } from "../../../lib/itemDetailUtils";
import { formatInventoryV2SizeInventoryLabel } from "../../../lib/inventoryV2SizeInventoryLabel";
import { isInventoryV2RawMaterialGroupParent } from "../../../lib/inventoryV2GradeCatalog";
import {
  RAW_MATERIAL_CATEGORY,
  TOOLING_CATEGORY,
  type CatalogItem,
} from "../../../types/item.types";
import { inv2FieldSelectClass } from "../../../pages/inventory-v2/inventoryV2Ui";
import { InventoryV2GradeMaterialFormControls } from "../../../pages/inventory-v2/components/InventoryV2GradeMaterialBar";

interface Props {
  item: CatalogItem;
  onInventoryChange?: () => void;
  /** Inventory v2 group parents (raw material / tooling) stock lives on size rows. */
  inventoryV2?: boolean;
}

type SizeOption = { id: number; label: string };

export const ItemDetailInventoryTab: React.FC<Props> = ({
  item,
  onInventoryChange,
  inventoryV2 = false,
}) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState<{ inventory: any; transactions: any[]; freeIssueGrns?: any[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [sizeOptions, setSizeOptions] = useState<SizeOption[]>([]);
  const [sizesLoading, setSizesLoading] = useState(false);
  const [selectedSizeId, setSelectedSizeId] = useState<number | null>(null);
  const [adjusting, setAdjusting] = useState(false);
  const [adjustForm, setAdjustForm] = useState({ delta: 0, reference: "", reason: "" });
  const [gradeParentsLoading, setGradeParentsLoading] = useState(false);
  const [gradeParents, setGradeParents] = useState<
    Awaited<ReturnType<typeof inventoryV2GroupService.listRawMaterialParentsByGrade>>
  >([]);
  const [inventoryParentId, setInventoryParentId] = useState<number>(item.id);
  const [activeMaterialForm, setActiveMaterialForm] = useState(
    String(item.material_form || "").trim()
  );
  const highlightGrn = (searchParams.get("grn") || "").trim().toLowerCase();
  const highlightedGrnRef = useRef<HTMLDivElement | null>(null);

  const isGroupParent = Boolean(item.isGroup ?? item.is_group);
  const category = String(item.inventory_category || "").trim();
  const useSizePicker =
    inventoryV2 &&
    isGroupParent &&
    (category === RAW_MATERIAL_CATEGORY || category === TOOLING_CATEGORY);

  const showGradeMaterialHub =
    inventoryV2 &&
    isGroupParent &&
    category === RAW_MATERIAL_CATEGORY &&
    isInventoryV2RawMaterialGroupParent(item);

  const gradeHubTitle = showGradeMaterialHub
    ? String(item.material_grade || item.itemName || "").trim()
    : "";

  const sizeContextParentId = showGradeMaterialHub ? inventoryParentId : item.id;

  const inventoryItemId = useMemo(() => {
    if (useSizePicker) return selectedSizeId;
    return item.id;
  }, [useSizePicker, selectedSizeId, item.id]);

  const selectedSizeLabel = useMemo(
    () => sizeOptions.find((o) => o.id === selectedSizeId)?.label ?? "",
    [sizeOptions, selectedSizeId]
  );

  useEffect(() => {
    if (!highlightGrn || !highlightedGrnRef.current) return;
    highlightedGrnRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [highlightGrn, data?.freeIssueGrns]);

  useEffect(() => {
    if (!showGradeMaterialHub || !gradeHubTitle) {
      setGradeParents([]);
      setInventoryParentId(item.id);
      return;
    }
    let cancelled = false;
    setGradeParentsLoading(true);
    inventoryV2GroupService
      .listRawMaterialParentsByGrade(gradeHubTitle)
      .then((rows) => {
        if (!cancelled) setGradeParents(rows);
      })
      .catch(() => {
        if (!cancelled) setGradeParents([]);
      })
      .finally(() => {
        if (!cancelled) setGradeParentsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showGradeMaterialHub, gradeHubTitle, item.id]);

  useEffect(() => {
    if (!showGradeMaterialHub || gradeParentsLoading) return;
    if (!gradeParents.length) {
      setInventoryParentId(item.id);
      return;
    }
    const formParam = searchParams.get("form")?.trim();
    if (formParam) {
      const row = gradeParents.find((p) => String(p.material_form || "").trim() === formParam);
      if (row) {
        setInventoryParentId(row.parentId);
        setActiveMaterialForm(formParam);
        return;
      }
    }
    const onRoute = gradeParents.find((p) => p.parentId === item.id);
    if (onRoute) {
      setInventoryParentId(onRoute.parentId);
      setActiveMaterialForm(String(onRoute.material_form || "").trim());
      return;
    }
    const itemForm = String(item.material_form || "").trim();
    const byForm = itemForm
      ? gradeParents.find((p) => String(p.material_form || "").trim() === itemForm)
      : undefined;
    if (byForm) {
      setInventoryParentId(byForm.parentId);
      setActiveMaterialForm(itemForm);
      return;
    }
    const first = gradeParents[0];
    setInventoryParentId(first.parentId);
    setActiveMaterialForm(String(first.material_form || "").trim());
  }, [
    showGradeMaterialHub,
    gradeParents,
    gradeParentsLoading,
    item.id,
    item.material_form,
    searchParams,
  ]);

  const loadSizes = useCallback(async () => {
    if (!useSizePicker) {
      setSizeOptions([]);
      setSelectedSizeId(null);
      return;
    }
    if (!sizeContextParentId) {
      setSizeOptions([]);
      setSelectedSizeId(null);
      return;
    }
    setSizesLoading(true);
    try {
      const ctx = await inventoryV2GroupService.getGroupContext(sizeContextParentId);
      const parentRow = ctx.parent
        ? await itemService.getById(ctx.parent.id)
        : await itemService.getById(sizeContextParentId);
      const sizes = ctx.sizes || [];
      const withLabels = await Promise.all(
        sizes.map(async (s) => {
          const full = await itemService.getById(s.id);
          return {
            id: s.id,
            label: formatInventoryV2SizeInventoryLabel(parentRow, full),
          };
        })
      );
      setSizeOptions(withLabels);
      setSelectedSizeId((prev) => {
        if (prev && withLabels.some((o) => o.id === prev)) return prev;
        return withLabels[0]?.id ?? null;
      });
    } catch (err) {
      console.error(err);
      setSizeOptions([]);
      setSelectedSizeId(null);
    } finally {
      setSizesLoading(false);
    }
  }, [useSizePicker, sizeContextParentId]);

  useEffect(() => {
    loadSizes();
  }, [loadSizes]);

  const fetchInventory = useCallback(
    async (cancelled = false) => {
      if (!inventoryItemId) {
        if (!cancelled) {
          setData(null);
          setLoading(false);
        }
        return;
      }
      setLoading(true);
      try {
        const result = await itemService.getInventory(inventoryItemId);
        if (!cancelled) setData(result);
      } catch (err) {
        console.error(err);
        if (!cancelled) setData(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    },
    [inventoryItemId]
  );

  useEffect(() => {
    let cancelled = false;
    fetchInventory(cancelled);
    return () => {
      cancelled = true;
    };
  }, [fetchInventory]);

  const handleAdjustInventory = async () => {
    if (adjustForm.delta === 0 || !inventoryItemId) return;
    try {
      await itemService.adjustInventory(inventoryItemId, adjustForm);
      setAdjusting(false);
      setAdjustForm({ delta: 0, reference: "", reason: "" });
      fetchInventory();
      onInventoryChange?.();
    } catch (err) {
      console.error(err);
      alert("Failed to adjust inventory.");
    }
  };

  if (useSizePicker && (sizesLoading || (showGradeMaterialHub && gradeParentsLoading))) {
    return (
      <div className="p-8 flex justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
      </div>
    );
  }

  if (useSizePicker && !sizeOptions.length) {
    return (
      <div className="p-8 text-center text-gray-500 max-w-md mx-auto">
        <p className="font-medium text-gray-800">No sizes yet</p>
        <p className="text-sm mt-2">
          Stock is tracked per size. Add a size from the Details tab, then manage inventory here.
        </p>
      </div>
    );
  }

  if (loading && !data) {
    return (
      <div className="p-8 flex justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
      </div>
    );
  }

  if (!data) {
    return <div className="p-8 text-center text-gray-500">Failed to load inventory data.</div>;
  }

  const { inventory, transactions, freeIssueGrns = [] } = data;

  return (
    <div className="flex flex-col gap-6">
      {useSizePicker && sizeOptions.length > 0 && (
        <div className="bg-white rounded-xl border border-[#E8E8E8] shadow-sm p-5 space-y-4">
          {showGradeMaterialHub && gradeHubTitle && gradeParents.length > 0 && (
            <div>
              <label className="block text-[13px] font-semibold text-[#1F192F] mb-1.5">
                Material form
              </label>
              <p className="text-xs text-[#6B7280] mb-3">
                Stock is tracked per size within each form (Round Bar, Hollow Bar, etc.). Switch form to
                manage inventory for that group — synced with the Details tab.
              </p>
              <InventoryV2GradeMaterialFormControls
                materialGrade={gradeHubTitle}
                activeParentId={inventoryParentId}
                activeMaterialForm={activeMaterialForm}
                onSelectParent={(parentId, form) => {
                  if (parentId === inventoryParentId) return;
                  setInventoryParentId(parentId);
                  setActiveMaterialForm(form);
                  setSelectedSizeId(null);
                  setSearchParams(
                    (prev) => {
                      const next = new URLSearchParams(prev);
                      next.set("form", form);
                      if (gradeHubTitle) next.set("grade", gradeHubTitle);
                      return next;
                    },
                    { replace: true }
                  );
                }}
                onAddMaterialForm={(form) => {
                  const q = new URLSearchParams({
                    create: "1",
                    materialGrade: gradeHubTitle,
                    materialForm: form,
                  });
                  navigate(`/inventory-v2?${q.toString()}`);
                }}
              />
            </div>
          )}
          <div>
          <label className="block text-[13px] font-semibold text-[#1F192F] mb-1.5">
            Size / length
          </label>
          <p className="text-xs text-[#6B7280] mb-3">
            Group parent rows do not hold stock. Choose a size to view and adjust its inventory.
          </p>
          <select
            value={selectedSizeId ?? ""}
            onChange={(e) => setSelectedSizeId(Number(e.target.value))}
            className={inv2FieldSelectClass}
          >
            {sizeOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
          {selectedSizeLabel && (
            <p className="text-xs text-[#6B7280] mt-2">
              Managing inventory for: <span className="font-medium text-[#1F192F]">{selectedSizeLabel}</span>
            </p>
          )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <p className="text-xs font-semibold text-gray-500 uppercase">Qty On Hand</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{inventory?.quantityOnHand ?? 0}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <p className="text-xs font-semibold text-gray-500 uppercase">Qty Available</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{inventory?.quantityAvailable ?? 0}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <p className="text-xs font-semibold text-gray-500 uppercase">Qty Reserved</p>
          <p className="text-2xl font-bold text-[#A00000] mt-1">{inventory?.quantityReserved ?? 0}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <p className="text-xs font-semibold text-gray-500 uppercase">Incoming</p>
          <p className="text-2xl font-bold text-blue-600 mt-1">{inventory?.quantityIncoming ?? 0}</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold text-[#1F192F]">Pieces Breakdown</h3>
            <p className="text-xs text-gray-500 mt-1">
              Warehouse and free-issue quantities only. Blank PO pieces stay on the customer job and are not
              included.
            </p>
          </div>
          <span className="text-sm font-bold text-gray-900">
            Total: {inventory?.totalPieces ?? inventory?.quantityOnHand ?? 0}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg border border-gray-200 px-3 py-3">
            <p className="text-xs font-semibold uppercase text-gray-500">Warehouse Pieces</p>
            <p className="mt-1 text-xl font-bold text-gray-900">
              {inventory?.warehousePieces ?? inventory?.quantityOnHand ?? 0}
            </p>
          </div>
          <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-3">
            <p className="text-xs font-semibold uppercase text-sky-700">Free-Issue Pieces</p>
            <p className="mt-1 text-xl font-bold text-sky-900">{inventory?.freeIssuePieces ?? 0}</p>
            <p className="mt-1 text-[11px] text-sky-700">
              Available {inventory?.freeIssueAvailable ?? 0} / Allocated {inventory?.freeIssueAllocated ?? 0}
            </p>
          </div>
        </div>
        <div className="mt-4 border-t border-gray-100 pt-3">
          <p className="text-xs font-semibold uppercase text-gray-500 mb-2">Free-Issue GRNs</p>
          {freeIssueGrns.length > 0 ? (
            <div className="space-y-2">
              {freeIssueGrns.map((grn: any) => {
                const isHighlighted =
                  highlightGrn &&
                  String(grn.grnNumber || "").trim().toLowerCase() === highlightGrn;
                return (
                <div
                  key={grn.id}
                  ref={isHighlighted ? highlightedGrnRef : undefined}
                  className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs ${
                    isHighlighted
                      ? "bg-red-50 border border-[#A00000]/40 ring-1 ring-[#A00000]/25"
                      : "bg-gray-50"
                  }`}
                >
                  <span className="font-semibold text-gray-800">{grn.grnNumber}</span>
                  <span className="text-gray-600">
                    {grn.remainingQty} remaining / {grn.receivedQty} received
                  </span>
                </div>
                );
              })}
            </div>
          ) : (
            <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-500">
              No Free-Issue GRNs recorded for this item.
            </p>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex flex-col min-h-[300px]">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-[#1F192F]">Transaction Ledger</h3>
          <button
            onClick={() => setAdjusting(true)}
            className="px-4 py-1.5 text-sm font-semibold rounded-lg text-white bg-[#A00000] hover:bg-[#8A0000] transition-colors shadow-sm"
          >
            Adjust Stock
          </button>
        </div>

        {adjusting && (
          <div className="px-6 py-4 bg-gray-50 border-b border-gray-200 flex flex-wrap gap-4 items-end">
            <div className="w-32">
              <label className="block text-xs font-semibold text-gray-500 mb-1">Delta Qty (+/-)</label>
              <input
                type="number"
                value={adjustForm.delta}
                onChange={(e) => setAdjustForm({ ...adjustForm, delta: Number(e.target.value) })}
                className="w-full h-10 px-3 rounded-lg border border-gray-300 focus:border-[#A00000] outline-none text-sm"
                placeholder="e.g. -5, 10"
              />
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className="block text-xs font-semibold text-gray-500 mb-1">Reason</label>
              <input
                type="text"
                value={adjustForm.reason}
                onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-gray-300 focus:border-[#A00000] outline-none text-sm"
                placeholder="e.g. Cycle Count, Scrap"
              />
            </div>
            <div className="w-48">
              <label className="block text-xs font-semibold text-gray-500 mb-1">Reference (Optional)</label>
              <input
                type="text"
                value={adjustForm.reference}
                onChange={(e) => setAdjustForm({ ...adjustForm, reference: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-gray-300 focus:border-[#A00000] outline-none text-sm"
                placeholder="e.g. CC-101"
              />
            </div>
            <div className="flex items-end gap-2">
              <button
                onClick={handleAdjustInventory}
                disabled={adjustForm.delta === 0}
                className="h-10 px-4 rounded-lg bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 disabled:opacity-50"
              >
                Apply
              </button>
              <button
                onClick={() => setAdjusting(false)}
                className="h-10 px-4 rounded-lg bg-white border border-gray-300 text-gray-700 text-sm font-medium hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Date</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Type</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Reference</th>
                <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Delta</th>
                <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Resulting Qty</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">User</th>
              </tr>
            </thead>
            <tbody>
              {transactions?.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                    No transactions found for this item.
                  </td>
                </tr>
              ) : (
                transactions?.map((tx: any) => (
                  <tr key={tx.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="px-4 py-3 text-gray-600">
                      {formatItemDate(tx.transactionDate || tx.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-medium text-gray-900">{tx.transactionType}</td>
                    <td className="px-4 py-3 text-gray-500">{tx.notes || "—"}</td>
                    <td
                      className={`px-4 py-3 text-right font-bold ${
                        tx.quantityChange > 0
                          ? "text-green-600"
                          : tx.quantityChange < 0
                            ? "text-red-600"
                            : "text-gray-500"
                      }`}
                    >
                      {tx.quantityChange > 0 ? "+" : ""}
                      {tx.quantityChange}
                    </td>
                    <td className="px-4 py-3 text-right font-medium">{tx.resultingQuantity ?? "—"}</td>
                    <td className="px-4 py-3 text-gray-500">{tx.user?.name || tx.userId || "System"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
