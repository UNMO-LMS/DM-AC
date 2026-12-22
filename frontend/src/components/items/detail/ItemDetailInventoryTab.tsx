import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { itemService } from "../../../api/itemService";
import { inventoryV2GroupService } from "../../../api/inventoryV2GroupService";
import { InventoryStatCards } from "../../ui/inventory-stat-cards";
import { CursorCard, CursorCardsContainer } from "../../ui/cursor-cards";
import { LedgerTable } from "../../ui/ledger-table";
import { AdjustReveal, FadeSwap } from "../../ui/adjust-reveal";
import { InventoryReveal, InventorySkeleton } from "../../ui/inventory-reveal";
import { AnnouncementBanner } from "../../ui/announcement-banner";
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
      <InventorySkeleton />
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
      <InventorySkeleton />
    );
  }

  if (!data) {
    return <div className="p-8 text-center text-gray-500">Failed to load inventory data.</div>;
  }

  const { inventory, transactions, freeIssueGrns = [] } = data;

  return (
    <InventoryReveal>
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

      <InventoryStatCards inventory={inventory} />

      <div className="bg-white rounded-xl border border-[#CBD5E1] shadow-sm overflow-hidden">
        <header className="flex items-center justify-between gap-3 px-3.5 py-2.5 border-b border-[rgba(160,0,0,0.12)] bg-[linear-gradient(90deg,rgba(160,0,0,0.09)_0%,rgba(160,0,0,0.03)_100%)]">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-[16px] leading-6 font-semibold text-[#0F172A]">Pieces Breakdown</h3>
              <span className="group relative inline-flex">
                <button
                  type="button"
                  aria-label="About Pieces Breakdown"
                  aria-describedby="pieces-info"
                  className="flex size-5 items-center justify-center rounded-full border border-[#A00000]/40 bg-white font-serif text-xs font-bold italic text-[#A00000] hover:bg-[#A00000] hover:text-white focus-visible:ring-2 focus-visible:ring-[#A00000]/30"
                >
                  i
                </button>
                <span
                  id="pieces-info"
                  role="tooltip"
                  className="pointer-events-none invisible absolute left-1/2 top-full z-20 mt-2 w-60 -translate-x-1/2 rounded-lg bg-[#0F172A] px-3 py-2 text-xs font-normal leading-5 text-white opacity-0 shadow-lg transition-opacity duration-200 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
                >
                  Warehouse and free-issue quantities only. Blank PO pieces stay on the customer job and are not
                  included.
                </span>
              </span>
            </div>
          </div>
          <span className="shrink-0 text-sm font-bold text-gray-900">
            Total: {inventory?.totalPieces ?? inventory?.quantityOnHand ?? 0}
          </span>
        </header>
        <CursorCardsContainer className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-5 pb-0 text-sm">
          <CursorCard>
            <div className="px-4 py-3">
              <p className="text-xs font-semibold uppercase text-gray-500">Warehouse Pieces</p>
              <p className="mt-1 text-xl font-bold text-gray-900">
                {inventory?.warehousePieces ?? inventory?.quantityOnHand ?? 0}
              </p>
            </div>
          </CursorCard>
          <CursorCard primaryHue="#7DD3FC" secondaryHue="#0284C7" borderColor="#BAE6FD" illuminationColor="#0284C714">
            <div className="px-4 py-3">
              <p className="text-xs font-semibold uppercase text-sky-700">Free-Issue Pieces</p>
              <p className="mt-1 text-xl font-bold text-sky-900">{inventory?.freeIssuePieces ?? 0}</p>
              <p className="mt-1 text-[11px] text-sky-700">
                Available {inventory?.freeIssueAvailable ?? 0} / Allocated {inventory?.freeIssueAllocated ?? 0}
              </p>
            </div>
          </CursorCard>
        </CursorCardsContainer>
        <div className="mx-5 mb-5 mt-4 border-t border-gray-100 pt-3">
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
            <AnnouncementBanner title="No Free-Issue GRNs recorded for this item." description="Free-issue GRNs for this item will appear here." />
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex flex-col min-h-[300px]">
        <div className="px-3.5 py-2.5 min-h-[57px] flex-wrap gap-2 border-b border-[rgba(160,0,0,0.12)] bg-[linear-gradient(90deg,rgba(160,0,0,0.09)_0%,rgba(160,0,0,0.03)_100%)] flex items-center justify-between">
          <h3 className="text-[16px] leading-6 font-semibold text-[#0F172A]">Transaction Ledger</h3>
          <button
            onClick={() => setAdjusting(true)}
            className="px-4 py-1.5 text-sm font-semibold rounded-lg text-white bg-[#A00000] hover:bg-[#8A0000] transition-colors shadow-sm"
          >
            Adjust Stock
          </button>
        </div>

        <AdjustReveal open={adjusting}>
          <div className="border-b border-[#CBD5E1] bg-slate-50 p-4">
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-[200px_1fr_220px]">
                <div>
                  <label htmlFor="adjust-delta" className="mb-1.5 block text-xs font-semibold text-[#475569]">
                    Delta Qty (+/-)
                  </label>
                  <div className="flex h-10 overflow-hidden rounded-lg border border-gray-300 focus-within:border-[#A00000] focus-within:ring-2 focus-within:ring-[#A00000]/15">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      onClick={() => setAdjustForm({ ...adjustForm, delta: adjustForm.delta - 1 })}
                      className="w-10 shrink-0 border-r border-gray-200 text-lg text-slate-600 hover:bg-red-50 hover:text-[#A00000]"
                    >
                      -
                    </button>
                    <input
                      id="adjust-delta"
                      type="number"
                      value={adjustForm.delta || ""}
                      onChange={(e) => setAdjustForm({ ...adjustForm, delta: Number(e.target.value) })}
                      className="w-full min-w-0 text-center text-sm font-bold tabular-nums outline-none"
                      placeholder="0"
                    />
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      onClick={() => setAdjustForm({ ...adjustForm, delta: adjustForm.delta + 1 })}
                      className="w-10 shrink-0 border-l border-gray-200 text-lg text-slate-600 hover:bg-green-50 hover:text-green-700"
                    >
                      +
                    </button>
                  </div>
                </div>
                <div>
                  <label htmlFor="adjust-reason" className="mb-1.5 block text-xs font-semibold text-[#475569]">
                    Reason
                  </label>
                  <input
                    id="adjust-reason"
                    type="text"
                    value={adjustForm.reason}
                    onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
                    className="h-10 w-full rounded-lg border border-gray-300 px-3 text-sm outline-none focus:border-[#A00000] focus:ring-2 focus:ring-[#A00000]/15"
                    placeholder="e.g. Cycle Count, Scrap"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {["Cycle Count", "Scrap", "Damaged", "Correction"].map((reason) => (
                      <button
                        key={reason}
                        type="button"
                        onClick={() => setAdjustForm({ ...adjustForm, reason })}
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                          adjustForm.reason === reason
                            ? "border-[#A00000] bg-red-50 text-[#A00000]"
                            : "border-gray-200 text-slate-600 hover:border-[#A00000]/40"
                        }`}
                      >
                        {reason}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label htmlFor="adjust-reference" className="mb-1.5 block text-xs font-semibold text-[#475569]">
                    Reference (Optional)
                  </label>
                  <input
                    id="adjust-reference"
                    type="text"
                    value={adjustForm.reference}
                    onChange={(e) => setAdjustForm({ ...adjustForm, reference: e.target.value })}
                    className="h-10 w-full rounded-lg border border-gray-300 px-3 text-sm outline-none focus:border-[#A00000] focus:ring-2 focus:ring-[#A00000]/15"
                    placeholder="e.g. CC-101"
                  />
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-3">
                <p className="text-sm text-[#475569]" aria-live="polite">
                  New on-hand qty: {Number(inventory?.quantityOnHand ?? 0)}
                  {" \u2192 "}
                  <FadeSwap className={Number(inventory?.quantityOnHand ?? 0) + adjustForm.delta < 0 ? "text-red-600" : "text-[#0F172A]"} value={Number(inventory?.quantityOnHand ?? 0) + adjustForm.delta} />
                  {Number(inventory?.quantityOnHand ?? 0) + adjustForm.delta < 0 && (
                    <span className="ml-2 text-xs text-red-600">Stock negative ho jayega</span>
                  )}
                </p>
                <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row">
                  <button
                    type="button"
                    onClick={() => {
                      setAdjusting(false);
                      setAdjustForm({ delta: 0, reference: "", reason: "" });
                    }}
                    className="h-10 rounded-lg border border-gray-300 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleAdjustInventory}
                    disabled={adjustForm.delta === 0}
                    className="h-10 rounded-lg bg-[#A00000] px-5 text-sm font-semibold text-white hover:bg-[#8A0000] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Apply adjustment
                  </button>
                </div>
              </div>
            </div>
          </div>
        </AdjustReveal>

        <LedgerTable rows={transactions} formatDate={formatItemDate} />
      </div>
    </InventoryReveal>
  );
};
