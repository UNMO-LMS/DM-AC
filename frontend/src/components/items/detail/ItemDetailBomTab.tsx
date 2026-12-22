import React, { Fragment, useEffect, useState, useCallback } from "react";
import { ItemTabSkeleton } from "./ItemTabSkeleton";
import { ArrowDown as BomSortDesc, ArrowUp as BomSortAsc, ArrowUpDown as BomSortNone } from "lucide-react";
import { BoxedPager } from "../../ui/pagination";
import { BomNote, BomRowActions, useBomColumnWidths } from "./BomTableParts";
import "../../../styles/bom-table.css";
import { useSearchParams } from "react-router-dom";
import { Loader2, Layers, List, Edit2, Save, X, Trash2, Scissors, Calculator, Lightbulb, Plus } from "lucide-react";
import toast from "react-hot-toast";
import { bomService } from "../../../api/bomService";
import { itemService } from "../../../api/itemService";
import { formatItemCurrency } from "../../../lib/itemDetailUtils";
import { isMakeItem } from "../../../lib/itemFilters";
import {
  getCatalogAvatarSource,
  getItemImageSrc,
  isImagePathNormalized,
} from "../../../lib/itemDetailUtils";

function resolveBomRowCoverPath(
  componentItem: unknown,
  fallbackItemImage?: string | null
): string | null {
  const comp = componentItem as
    | {
        itemImage?: string | null;
        attachments?: Array<string | { name?: string; path?: string; filePath?: string }> | string | null;
        v2GradeHub?: { gradeCoverImage?: string | null };
      }
    | null
    | undefined;
  if (!comp && !fallbackItemImage) return null;
  return getCatalogAvatarSource({
    ...(comp || {}),
    itemImage: comp?.itemImage ?? fallbackItemImage,
  });
}
import type { CatalogItem } from "../../../types/item.types";
import { RAW_MATERIAL_CATEGORY, TOOLING_CATEGORY } from "../../../types/item.types";
import { RoundBarAllowanceModal } from "./RoundBarAllowanceModal";
import {
  MaterialFormulaPanel,
  type MaterialFormulaSavePayload,
  type MaterialFormKind,
} from "../../../features/bom/components/MaterialFormulaPanel";
import { lookupDensityByGrade } from "../../../features/bom/config/materialDensity";
import {
  clampPieceQty,
  computeBilletFormula,
  computeHexBarFormula,
  computeHollowBarFormula,
  computeRoundBarFormula,
  computeSheetFormula,
  isHexMaterialForm,
  isSheetMaterialForm,
  parseCatalogDimensionMm,
  parseThicknessMm,
  DEFAULT_BAR_FACING_MM,
  DEFAULT_BAR_KERF_MM,
  DEFAULT_BILLET_CLEANUP_MM,
  DEFAULT_MIN_REUSABLE_MM,
  lineCost,
  roundMoney2,
  storeUnitPrice,
} from "../../../features/bom/utils/materialFormulaCost";
import { BomRawMaterialSizePicker } from "../../../features/bom/components/BomRawMaterialSizePicker";
import { MaterialSuggestionPanel } from "../../../features/bom/components/MaterialSuggestionPanel";
import { WholeBomSuggestionPanel } from "../../../features/bom/components/WholeBomSuggestionPanel";
import {
  shouldShowPerLineBomSuggestion,
  shouldShowRootBomSuggestion,
} from "../../../features/bom/utils/bomSuggestionVisibility";
import { inventoryV2GroupService } from "../../../api/inventoryV2GroupService";
import {
  bomComponentCategoryLabel,
  bomComponentDisplayLines,
} from "../../../lib/bomComponentDisplay";
import summaryIcon from "../../../assets/inventory/summary.svg";
import bomItemsIcon from "../../../assets/inventory/sizes.svg";

function bomDataCellClass(v2: boolean, muted = false) {
  if (v2) {
    return `w-full h-10 px-1.5 flex items-center justify-center text-[13px] font-normal ${
      muted ? "text-[#9CA3AF]" : "text-[#0F172A]"
    }`;
  }
  return muted
    ? "w-full h-9 bg-gray-100 rounded-lg flex items-center justify-center text-sm font-medium text-gray-400"
    : "w-full h-9 bg-gray-100 rounded-lg flex items-center justify-center text-xs font-medium text-gray-700";
}

function bomDataCellInputClass(v2: boolean) {
  return v2
    ? "w-full h-10 px-1.5 text-center bg-white border border-[#CBD5E1] rounded-[6px] text-xs font-medium text-[#0F172A] focus:ring-2 focus:ring-[#A00000]/25 focus:border-[#A00000] outline-none"
    : "w-full h-9 text-center bg-gray-100 rounded-lg text-xs font-medium text-gray-900 border-none focus:ring-2 focus:ring-[#BF0B1B]";
}

function BomTabSectionHeader({
  title,
  subtitle,
  action,
  iconSrc = summaryIcon,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  iconSrc?: string;
}) {
  return (
    <header className="px-3.5 py-2.5 min-h-[57px] rounded-t-[10px] border-b border-[rgba(160,0,0,0.12)] bg-[linear-gradient(90deg,rgba(160,0,0,0.09)_0%,rgba(160,0,0,0.03)_100%)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div className="flex items-start gap-3 min-w-0">
        <div
          className="hidden"
          aria-hidden
        >
          <img src={iconSrc} alt="" className="w-[22px] h-[22px]" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-[16px] leading-6 font-semibold text-[#0F172A]">{title}</h2>
            {subtitle ? (
              <span className="group relative inline-flex">
                <button
                  type="button"
                  aria-label={`About ${title}`}
                  aria-describedby={`bom-info-${title.replace(/\s+/g, "-")}`}
                  className="flex size-5 items-center justify-center rounded-full border border-[#A00000]/40 bg-white font-serif text-xs font-bold italic text-[#A00000] hover:bg-[#A00000] hover:text-white focus-visible:ring-2 focus-visible:ring-[#A00000]/30"
                >
                  i
                </button>
                <span
                  id={`bom-info-${title.replace(/\s+/g, "-")}`}
                  role="tooltip"
                  className="pointer-events-none invisible absolute left-1/2 top-full z-30 mt-2 w-60 -translate-x-1/2 rounded-lg bg-[#0F172A] px-3 py-2 text-xs font-normal leading-5 text-white opacity-0 shadow-lg transition-opacity duration-200 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
                >
                  {subtitle}
                </span>
              </span>
            ) : null}
          </div>
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

interface Props {
  item: CatalogItem;
  /** Inventory v2 cascade picker for raw material sizes (Items v2 BOM). */
  rawMaterialPickerV2?: boolean;
  onItemUpdated?: () => void;
  onGoToDetails?: () => void;
}

function sheetCatalogDimensionsMm(comp: any): { sheetLengthMm: number; sheetWidthMm: number } {
  return {
    sheetLengthMm: parseCatalogDimensionMm(comp?.length) ?? 0,
    sheetWidthMm: parseCatalogDimensionMm(comp?.width) ?? 0,
  };
}

function formulaRowCatalogPrice(row: any): number {
  const comp = row.componentItem as any;
  const catalog = Number(row.catalogUnitPrice ?? 0);
  if (catalog > 0) return catalog;
  const itemPrice = Number(comp?.unitPrice ?? comp?.default_unit_price ?? 0);
  return itemPrice > 0 ? itemPrice : 0;
}

export const ItemDetailBomTab: React.FC<Props> = ({
  item,
  rawMaterialPickerV2 = false,
  onItemUpdated,
  onGoToDetails,
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [enablingMakeType, setEnablingMakeType] = useState(false);
  const [bom, setBom] = useState<any[]>([]);
  const [explodedBom, setExplodedBom] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isExplodedView, setIsExplodedView] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [bomSearch, setBomSearch] = useState("");
  const [bomSort, setBomSort] = useState<{ key: "name" | "category" | "qty" | "uom"; asc: boolean } | null>(null);
  const [bomPage, setBomPage] = useState(1);
  const { gridStyle: bomGridStyle, headProps: bomHeadProps } = useBomColumnWidths();
  const [bomPageSize, setBomPageSize] = useState(10);
  useEffect(() => {
    setBomPage(1);
  }, [bomSearch, bomSort, isExplodedView]);
  const [editForm, setEditForm] = useState({
    quantity: 1,
    unit_of_measure: "Pieces",
    notes: "",
    unit_price: "" as string | number,
    catalogUnitPrice: 0,
    cut_length: "" as string | number,
    kerf_allowance: 3,
    facing_allowance: 2,
    bar_outer_diameter: "" as string | number,
    bar_inner_diameter: "" as string | number,
    material_grade: "" as string,
    stock_length_mm: "" as string | number,
    section_profile: "" as string | number,
    part_length: "" as string | number,
    part_width: "" as string | number,
    part_spacing: 5,
    border_margin: 10,
    cleanup_allowance: 3,
    block_mode: "discrete" as "discrete" | "cut",
  });
  const [allowanceModalOpen, setAllowanceModalOpen] = useState(false);
  const [activeAllowanceRow, setActiveAllowanceRow] = useState<any | null>(null);
  const [isAllowanceModalForNew, setIsAllowanceModalForNew] = useState(false);
  const [formulaRowId, setFormulaRowId] = useState<number | null>(null);
  const [suggestionRowId, setSuggestionRowId] = useState<number | null>(null);
  const [suggestionExpanded, setSuggestionExpanded] = useState(false);
  const assemblyFromUrl = Math.max(1, Math.round(Number(searchParams.get("assemblyQty") || "1") || 1));
  const [assemblyBuildQty, setAssemblyBuildQty] = useState(assemblyFromUrl);

  useEffect(() => {
    const q = Math.max(1, Math.round(Number(searchParams.get("assemblyQty") || "1") || 1));
    setAssemblyBuildQty(q);
  }, [searchParams]);

  const handleAssemblyQtyChange = useCallback(
    (qty: number) => {
      const nextQty = Math.max(1, Math.min(500, Math.round(qty) || 1));
      setAssemblyBuildQty(nextQty);
      const next = new URLSearchParams(searchParams);
      next.set("assemblyQty", String(nextQty));
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );
  const [siblingSizes, setSiblingSizes] = useState<
    Array<{ stockLengthMm: number; odMm?: number; sizeLabel?: string | null }>
  >([]);
  const [formulaSaving, setFormulaSaving] = useState(false);
  const [newCutLength, setNewCutLength] = useState<string>("");
  const [newKerf, setNewKerf] = useState<number>(3);
  const [newFacing, setNewFacing] = useState<number>(2);
  const [newBarDiameter, setNewBarDiameter] = useState<string>("");
  const [newInnerDiameter, setNewInnerDiameter] = useState<string>("");
  const [newSectionProfile, setNewSectionProfile] = useState<string>("");
  const [newPartLength, setNewPartLength] = useState<string>("");
  const [newPartWidth, setNewPartWidth] = useState<string>("");
  const [newSpacing, setNewSpacing] = useState<number>(5);
  const [newBorderMargin, setNewBorderMargin] = useState<number>(10);
  const [newCleanupAllowance, setNewCleanupAllowance] = useState<number>(3);
  const [newBlockMode, setNewBlockMode] = useState<"discrete" | "cut">("discrete");
  const [bomNotes, setBomNotes] = useState(item.bom_notes || "");
  const [savingBomNotes, setSavingBomNotes] = useState(false);

  const handleSaveBomNotes = async () => {
    setSavingBomNotes(true);
    try {
      await itemService.update(item.id, { bom_notes: bomNotes } as any);
      toast.success("BOM internal notes saved");
    } catch (err) {
      console.error(err);
      toast.error("Failed to save BOM notes");
    } finally {
      setSavingBomNotes(false);
    }
  };

  const [allItems, setAllItems] = useState<CatalogItem[]>([]);
  const [addingComponent, setAddingComponent] = useState(false);
  const [createComponentOpen, setCreateComponentOpen] = useState(false);

  useEffect(() => {
    if (rawMaterialPickerV2) {
      // v2 BOM uses BomRawMaterialSizePicker only — never the legacy inline catalog form.
      setAddingComponent(false);
      setV2PickerCategory("");
      setComponentQuery("");
      setComponentSuggestions([]);
      setNewComponentId("");
    }
  }, [rawMaterialPickerV2]);
  const [newComponentId, setNewComponentId] = useState<number | "">("");
  const [newComponentQty, setNewComponentQty] = useState(1);
  const [newComponentUom, setNewComponentUom] = useState("Pieces");
  const [componentQuery, setComponentQuery] = useState("");
  const [componentSuggestions, setComponentSuggestions] = useState<CatalogItem[]>([]);
  const [, setV2PickerCategory] = useState("");

  const BOM_UOM_OPTIONS = ["Pieces", "Kg", "Meter", "Liter"];

  const normalizeUom = (raw?: string | null) => {
    const v = String(raw || "").trim();
    if (!v) return "Pieces";
    if (/^pcs?$/i.test(v) || /^pieces?$/i.test(v)) return "Pieces";
    const match = BOM_UOM_OPTIONS.find((o) => o.toLowerCase() === v.toLowerCase());
    return match || v;
  };

  const isPiecesUom = (uom: string) => normalizeUom(uom) === "Pieces";

  const getSearchTitle = (cat: CatalogItem) =>
    cat.itemName || cat.itemTitle || cat.itemId || (cat.id != null ? `Item #${cat.id}` : "Item");

  const getSearchDescription = (cat: CatalogItem) => (cat.itemSubtitle || "").trim();

  const fetchBom = useCallback(async () => {
    setLoading(true);
    try {
      const data = await bomService.getBom(item.id);
      setBom(data);
      if (isExplodedView) {
        const exploded = await bomService.explodeBom(item.id, 1);
        setExplodedBom(exploded);
      }
    } catch (err) {
      console.error("Failed to fetch BOM", err);
    } finally {
      setLoading(false);
    }
  }, [item.id, isExplodedView]);

  const fetchItemsForDropdown = async () => {
    try {
      const data = await itemService.getAllWithInventory();
      // Exclude self from being added
      setAllItems(data.filter(i => i.id !== item.id));
    } catch (err) {
      console.error("Failed to fetch items", err);
    }
  };

  useEffect(() => {
    if (!isMakeItem(item)) return;
    fetchBom();
  }, [item, isExplodedView, fetchBom]);

  useEffect(() => {
    if (addingComponent && allItems.length === 0) {
      fetchItemsForDropdown();
    }
  }, [addingComponent]);

  useEffect(() => {
    if (!suggestionRowId) {
      setSiblingSizes([]);
      return;
    }
    const row = bom.find((r) => r.id === suggestionRowId);
    const compId = row?.componentItemId ?? row?.componentItem?.id;
    if (!compId) return;
    let cancelled = false;
    (async () => {
      try {
        const ctx = await inventoryV2GroupService.getGroupContext(compId);
        const pid = ctx.parent?.id;
        if (!pid) return;
        const sizes = await inventoryV2GroupService.listGroupSizes(pid);
        const withLen = await Promise.all(
          sizes.map(async (s) => {
            const it = await itemService.getById(s.id);
            return {
              stockLengthMm: Number(it.stock_length ?? 0),
              odMm: Number(it.outer_diameter ?? 0) || undefined,
              sizeLabel: s.sizeLabel,
            };
          })
        );
        if (!cancelled) {
          setSiblingSizes(withLen.filter((x) => x.stockLengthMm > 0));
        }
      } catch {
        if (!cancelled) setSiblingSizes([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [suggestionRowId, bom]);

  useEffect(() => {
    const q = componentQuery.trim().toLowerCase();
    if (!q || !addingComponent) {
      setComponentSuggestions([]);
      return;
    }
    const matched = allItems
      .filter((i) => {
        const hay = `${i.itemName || ""} ${i.itemTitle || ""} ${i.itemSubtitle || ""} ${i.description || ""} ${i.itemId || ""} ${(i as any).material_form || ""} ${i.inventory_category || ""}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 12);
    setComponentSuggestions(matched);
  }, [componentQuery, allItems, addingComponent]);

  const selectedComponent = allItems.find((i) => i.id === Number(newComponentId));

  const pickComponent = (cat: CatalogItem) => {
    setNewComponentId(cat.id);
    setComponentQuery(getSearchTitle(cat));
    setComponentSuggestions([]);
    setNewComponentUom(normalizeUom(cat.unit_of_measure));
    if ((cat as any).material_form === "Round Bar") {
      setNewComponentUom("Pieces");
      setNewBarDiameter(cat.outer_diameter != null ? String(cat.outer_diameter) : "");
      setNewInnerDiameter("");
      setNewCutLength("");
      setNewKerf(3);
      setNewFacing(2);
    } else if ((cat as any).material_form === "Hollow Bar") {
      setNewBarDiameter(cat.outer_diameter != null ? String(cat.outer_diameter) : "");
      setNewInnerDiameter((cat as any).inner_diameter != null ? String((cat as any).inner_diameter) : "");
      setNewCutLength("");
      setNewKerf(3);
      setNewFacing(2);
    } else if ((cat as any).material_form === "Hex") {
      setNewBarDiameter("");
      setNewInnerDiameter("");
      setNewSectionProfile(cat.section_profile != null ? String(cat.section_profile) : "");
      setNewCutLength("");
      setNewKerf(3);
      setNewFacing(2);
    } else if ((cat as any).material_form === "Sheet" || (cat as any).material_form === "Sheet / Plate") {
      setNewBarDiameter("");
      setNewInnerDiameter("");
      setNewCutLength("");
      setNewPartLength("");
      setNewPartWidth("");
      setNewKerf(1.5);
      setNewSpacing(5);
      setNewBorderMargin(10);
    } else if (
      (cat as any).material_form === "Block" ||
      (cat as any).material_form === "Billet / Block / Flat"
    ) {
      setNewBarDiameter("");
      setNewInnerDiameter("");
      setNewCutLength("");
      setNewPartLength("");
      setNewPartWidth("");
      setNewCleanupAllowance(3);
      setNewBlockMode("discrete");
    }
  };

  const handleSaveAllowance = async (
    k: number,
    f: number,
    sp?: number,
    mg?: number,
    cl?: number,
    minReusable?: number
  ) => {
    if (isAllowanceModalForNew) {
      setNewKerf(k);
      setNewFacing(f);
      if (sp != null) setNewSpacing(sp);
      if (mg != null) setNewBorderMargin(mg);
      if (cl != null) setNewCleanupAllowance(cl);
    } else if (activeAllowanceRow) {
      if (editingId === activeAllowanceRow.id) {
        setEditForm((prev) => ({
          ...prev,
          kerf_allowance: k,
          facing_allowance: f,
          part_spacing: sp != null ? sp : prev.part_spacing,
          border_margin: mg != null ? mg : prev.border_margin,
          cleanup_allowance: cl != null ? cl : prev.cleanup_allowance,
        }));
      } else {
        try {
          await bomService.updateBom(activeAllowanceRow.id, {
            kerf_allowance: k,
            facing_allowance: f,
            part_spacing: sp,
            border_margin: mg,
            cleanup_allowance: cl,
            ...(minReusable != null ? { min_reusable_mm: minReusable } : {}),
          });
          toast.success("Allowance updated");
          fetchBom();
        } catch (err) {
          console.error(err);
          toast.error("Failed to update allowance");
        }
      }
    }
  };

  const handleEnableMakeForBom = async () => {
    setEnablingMakeType(true);
    try {
      await itemService.update(item.id, { item_type: "Make Sell" });
      toast.success("Item type updated to Make Sell. You can now add BOM and routing.");
      onItemUpdated?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update item type.");
    } finally {
      setEnablingMakeType(false);
    }
  };

  if (!isMakeItem(item)) {
    const currentTypeLabel = (item.item_type || "").trim() || "Buy";
    return (
      <div className="flex flex-col items-center justify-center p-10 text-center border-2 border-dashed border-gray-200 rounded-xl bg-gray-50 max-w-2xl mx-auto my-4">
        <h3 className="text-lg font-semibold text-gray-900 mb-1.5">
          BOM &amp; Routing not enabled for this item
        </h3>
        <p className="text-sm text-gray-600 mb-1">
          This item is currently set to <span className="font-semibold text-gray-900">&ldquo;{currentTypeLabel}&rdquo;</span>.
        </p>
        <p className="text-sm text-gray-500 mb-5">
          Switching this item to <span className="font-semibold text-gray-700">Make Sell</span> unlocks BOM and Routing configuration so you can define components and production steps for jobs.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={enablingMakeType}
            onClick={() => void handleEnableMakeForBom()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#A00000] text-white text-sm font-semibold hover:bg-[#8A0000] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {enablingMakeType && <Loader2 className="w-4 h-4 animate-spin" />}
            Enable BOM &amp; Routing (Set as Make Sell)
          </button>
          {onGoToDetails && (
            <button
              type="button"
              disabled={enablingMakeType}
              onClick={onGoToDetails}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm font-semibold text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
            >
              Open Details tab
            </button>
          )}
        </div>
      </div>
    );
  }

  const handleAddComponent = async (componentOverride?: CatalogItem) => {
    const comp = componentOverride ?? selectedComponent;
    const componentId = componentOverride?.id ?? Number(newComponentId);
    if (!componentId || !comp) return;
    const alreadyInBom = bom.some(
      (row) => Number((row as any).componentItemId ?? (row as any).component_item_id) === Number(componentId)
    );
    if (alreadyInBom) {
      alert("This variation already exists in the BOM. Duplicate entries are not allowed.");
      return;
    }
    try {
      const isRoundBar = (comp as any)?.material_form === "Round Bar";
      const isHollowBar = (comp as any)?.material_form === "Hollow Bar";
      const isHex = isHexMaterialForm((comp as any)?.material_form);
      const isSheet =
        (comp as any)?.material_form === "Sheet" ||
        (comp as any)?.material_form === "Sheet / Plate";
      const isBlock =
        (comp as any)?.material_form === "Block" ||
        (comp as any)?.material_form === "Billet / Block / Flat";
      const isBar = isRoundBar || isHollowBar;
      const qty = componentOverride
        ? 1
        : isPiecesUom(newComponentUom)
          ? Math.max(1, Math.round(Number(newComponentQty) || 1))
          : newComponentQty;
      await bomService.createBom({
        parentItemId: item.id,
        componentItemId: componentId,
        quantity: qty,
        unit_of_measure: isRoundBar ? "Pieces" : normalizeUom(newComponentUom),
        ...(isBar
          ? {
              cut_length: newCutLength !== "" ? Number(newCutLength) : null,
              kerf_allowance: newKerf,
              facing_allowance: newFacing,
              bar_outer_diameter:
                newBarDiameter !== ""
                  ? Number(newBarDiameter)
                  : comp?.outer_diameter != null
                  ? Number(comp.outer_diameter)
                  : null,
              bar_inner_diameter:
                isHollowBar
                  ? newInnerDiameter !== ""
                    ? Number(newInnerDiameter)
                    : (comp as any)?.inner_diameter != null
                    ? Number((comp as any).inner_diameter)
                    : null
                  : null,
            }
          : isHex
          ? {
              cut_length: newCutLength !== "" ? Number(newCutLength) : null,
              kerf_allowance: newKerf,
              facing_allowance: newFacing,
              section_profile:
                newSectionProfile !== ""
                  ? Number(newSectionProfile)
                  : (comp as any)?.section_profile != null
                  ? Number((comp as any).section_profile)
                  : null,
            }
          : isSheet
          ? {
              part_length: newPartLength !== "" ? Number(newPartLength) : null,
              part_width: newPartWidth !== "" ? Number(newPartWidth) : null,
              part_spacing: newSpacing,
              border_margin: newBorderMargin,
              kerf_allowance: newKerf,
            }
          : isBlock
          ? {
              cleanup_allowance: newCleanupAllowance,
              block_mode: newBlockMode,
              cut_length: newBlockMode === "cut" && newCutLength !== "" ? Number(newCutLength) : null,
              kerf_allowance: newKerf,
              facing_allowance: newFacing,
            }
          : {}),
      });
      setAddingComponent(false);
      setCreateComponentOpen(false);
      setV2PickerCategory("");
      setNewComponentId("");
      setNewComponentQty(1);
      setNewComponentUom("Pieces");
      setComponentQuery("");
      setComponentSuggestions([]);
      setNewCutLength("");
      setNewBarDiameter("");
      setNewInnerDiameter("");
      setNewSectionProfile("");
      setNewPartLength("");
      setNewPartWidth("");
      setNewKerf(3);
      setNewFacing(2);
      setNewSpacing(5);
      setNewBorderMargin(10);
      setNewCleanupAllowance(3);
      setNewBlockMode("discrete");
      fetchBom();
    } catch (err: any) {
      console.error(err);
      const msg = String(err.response?.data?.message || err.message || "");
      if (/already exists|duplicate/i.test(msg)) {
        alert("This variation already exists in the BOM. Duplicate entries are not allowed.");
        return;
      }
      alert(msg || "Failed to add component.");
    }
  };

  const handleUpdateComponent = async (id: number) => {
    try {
      const editingRow = bom.find((r) => r.id === id);
      const editingIsRoundBar =
        editingRow?.isRoundBar ||
        (editingRow?.componentItem as any)?.material_form === "Round Bar" ||
        editingRow?.material_form === "Round Bar";
      const qty =
        editingIsRoundBar || isPiecesUom(editForm.unit_of_measure)
          ? clampPieceQty(editForm.quantity)
          : editForm.quantity;
      const parsedPrice = Number(editForm.unit_price);
      const hasCustomPrice =
        editForm.unit_price !== "" &&
        Number.isFinite(parsedPrice) &&
        Math.abs(parsedPrice - Number(editForm.catalogUnitPrice || 0)) > 0.0001;
      const isFormulaMaterial =
        editingIsRoundBar ||
        editingRow?.isHollowBar ||
        (editingRow?.componentItem as any)?.material_form === "Hollow Bar" ||
        editingRow?.isBlock ||
        (editingRow?.componentItem as any)?.material_form === "Block" ||
        (editingRow?.componentItem as any)?.material_form === "Billet / Block / Flat";
      const recomputed =
        isFormulaMaterial && editingRow?.price_per_kg != null
          ? recomputeFormulaPriceForQty(editingRow, qty)
          : null;
      const unitPriceToSave =
        recomputed != null
          ? recomputed
          : hasCustomPrice
            ? parsedPrice
            : null;
      await bomService.updateBom(id, {
        quantity: qty,
        unit_of_measure:
          isFormulaMaterial || editingIsRoundBar
            ? "Pieces"
            : normalizeUom(editForm.unit_of_measure),
        notes: editForm.notes,
        unit_price: unitPriceToSave,
        ...(recomputed != null ? { formula_qty: qty } : {}),
        cut_length: editForm.cut_length !== "" ? Number(editForm.cut_length) : null,
        kerf_allowance: editForm.kerf_allowance,
        facing_allowance: editForm.facing_allowance,
        bar_outer_diameter:
          editForm.bar_outer_diameter !== "" ? Number(editForm.bar_outer_diameter) : null,
        bar_inner_diameter:
          editForm.bar_inner_diameter !== "" ? Number(editForm.bar_inner_diameter) : null,
        ...(editingIsRoundBar
          ? {
              raw_material_grade_spec: editForm.material_grade.trim() || null,
              stock_length_mm:
                editForm.stock_length_mm !== "" ? Number(editForm.stock_length_mm) : null,
            }
          : {}),
        section_profile:
          editForm.section_profile !== "" ? Number(editForm.section_profile) : null,
        part_length: editForm.part_length !== "" ? Number(editForm.part_length) : null,
        part_width: editForm.part_width !== "" ? Number(editForm.part_width) : null,
        part_spacing: editForm.part_spacing,
        border_margin: editForm.border_margin,
        cleanup_allowance: editForm.cleanup_allowance,
        block_mode: editForm.block_mode,
      });
      setEditingId(null);
      fetchBom();
      toast.success("BOM component updated");
    } catch (err) {
      console.error(err);
      toast.error("Failed to update component.");
    }
  };

  const startEditingRow = (row: any, qty: number, uom: string) => {
    const effectivePrice = Number(row.unitPrice ?? row.unit_cost ?? row.unitCost ?? 0) || 0;
    const catalogPrice = Number(row.catalogUnitPrice ?? effectivePrice) || 0;
    setEditingId(row.id);
    setEditForm({
      quantity: isPiecesUom(uom) ? Math.max(1, Math.round(qty || 1)) : qty,
      unit_of_measure: normalizeUom(uom),
      notes: row.notes || "",
      unit_price: effectivePrice,
      catalogUnitPrice: catalogPrice,
      cut_length: row.cut_length != null ? row.cut_length : "",
      kerf_allowance: Number(row.kerf_allowance ?? 3),
      facing_allowance: Number(row.facing_allowance ?? 2),
      bar_outer_diameter:
        row.bar_outer_diameter != null
          ? row.bar_outer_diameter
          : row.componentItem?.outer_diameter != null
          ? row.componentItem.outer_diameter
          : "",
      bar_inner_diameter:
        row.bar_inner_diameter != null
          ? row.bar_inner_diameter
          : (row.componentItem as any)?.inner_diameter != null
          ? (row.componentItem as any).inner_diameter
          : "",
      material_grade: String(
        row.material_grade ||
          row.rawOverrides?.material_grade_spec ||
          (row.componentItem as any)?.material_grade ||
          ""
      ),
      stock_length_mm:
        row.stock_length_mm != null
          ? row.stock_length_mm
          : (row.componentItem as any)?.stock_length != null
          ? (row.componentItem as any).stock_length
          : "",
      section_profile:
        row.sectionProfile != null
          ? row.sectionProfile
          : row.section_profile != null
          ? row.section_profile
          : (row.componentItem as any)?.section_profile != null
          ? (row.componentItem as any).section_profile
          : "",
      part_length: row.part_length != null ? row.part_length : "",
      part_width: row.part_width != null ? row.part_width : "",
      part_spacing: Number(row.part_spacing ?? 5),
      border_margin: Number(row.border_margin ?? 10),
      cleanup_allowance: Number(row.cleanup_allowance ?? 3),
      block_mode: (row.block_mode || "discrete") as "discrete" | "cut",
    });
  };

  const recomputeFormulaPriceForQty = (row: any, qty: number): number | null => {
    const formName = String((row.componentItem as any)?.material_form || row.material_form || "");
    const density =
      row.density_g_cm3 != null && Number(row.density_g_cm3) > 0
        ? Number(row.density_g_cm3)
        : lookupDensityByGrade(row.material_grade || (row.componentItem as any)?.material_grade) || 0;
    const price = Number(row.price_per_kg) || 0;
    const length = Number(row.cut_length) || 0;
    const facing = Number(row.facing_allowance ?? DEFAULT_BAR_FACING_MM);
    const kerf = Number(row.kerf_allowance ?? DEFAULT_BAR_KERF_MM);
    const allowance = facing + kerf;
    const stock = Number(row.stock_length_mm ?? (row.componentItem as any)?.stock_length) || 0;
    const minReusable = Number(row.min_reusable_mm ?? DEFAULT_MIN_REUSABLE_MM);
    const od = Number(row.bar_outer_diameter ?? row.componentItem?.outer_diameter) || 0;

    if (formName === "Round Bar" && price > 0 && density > 0) {
      const r = computeRoundBarFormula({
        odMm: od,
        lengthPerPieceMm: length,
        allowanceMm: allowance,
        densityGcm3: density,
        pricePerKg: price,
        stockLengthMm: stock,
        qty,
        minReusableMm: minReusable,
      });
      return r.blocked ? null : storeUnitPrice(r.unitPrice);
    }
    if (formName === "Hollow Bar" && price > 0 && density > 0) {
      const id = Number(row.bar_inner_diameter ?? (row.componentItem as any)?.inner_diameter) || 0;
      const r = computeHollowBarFormula({
        odMm: od,
        idMm: id,
        lengthPerPieceMm: length,
        allowanceMm: allowance,
        densityGcm3: density,
        pricePerKg: price,
        stockLengthMm: stock,
        qty,
        minReusableMm: minReusable,
      });
      return r.blocked ? null : storeUnitPrice(r.unitPrice);
    }
    if (isHexMaterialForm(formName) && price > 0 && density > 0) {
      const profileRaw =
        row.sectionProfile ?? row.section_profile ?? (row.componentItem as any)?.section_profile;
      const sectionArea =
        row.section_area_mm2 != null && Number(row.section_area_mm2) > 0
          ? Number(row.section_area_mm2)
          : row.sectionAreaMm2 != null && Number(row.sectionAreaMm2) > 0
            ? Number(row.sectionAreaMm2)
            : null;
      const r = computeHexBarFormula({
        numericAfMm: profileRaw,
        sectionAreaMm2: sectionArea,
        lengthPerPieceMm: length,
        facingMm: facing,
        kerfMm: kerf,
        densityGcm3: density,
        pricePerKg: price,
        stockLengthMm: stock,
        qty,
        minReusableMm: minReusable,
      });
      return r.blocked ? null : storeUnitPrice(r.unitPrice);
    }
    if (
      (formName === "Block" || formName === "Billet / Block / Flat") &&
      price > 0
    ) {
      const basis = (row.price_basis === "per_billet" ? "per_billet" : "per_kg") as
        | "per_kg"
        | "per_billet";
      const r = computeBilletFormula({
        xMm: Number(row.billet_x_mm ?? (row.componentItem as any)?.length) || 0,
        yMm: Number(row.billet_y_mm ?? (row.componentItem as any)?.width) || 0,
        zMm: Number(row.billet_z_mm ?? (row.componentItem as any)?.height) || 0,
        finishedLengthMm: length,
        cleanupAllowanceMm: Number(row.cleanup_allowance ?? DEFAULT_BILLET_CLEANUP_MM),
        densityGcm3: density,
        price,
        priceBasis: basis,
        qty,
        partsPerBilletOverride: row.parts_per_billet != null ? Number(row.parts_per_billet) : null,
        blockMode: row.block_mode || "discrete",
      });
      return r.blocked ? null : storeUnitPrice(r.unitPrice);
    }
    if (isSheetMaterialForm(formName) && price > 0) {
      const basis = row.price_basis === "per_kg" ? "per_kg" : "per_sheet";
      const partL = Number(row.part_length) || 0;
      const partW = Number(row.part_width) || 0;
      const comp = row.componentItem as any;
      const { sheetLengthMm, sheetWidthMm } = sheetCatalogDimensionsMm(comp);
      const r = computeSheetFormula({
        partLengthMm: partL,
        partWidthMm: partW,
        sheetLengthMm,
        sheetWidthMm,
        thicknessMm: parseThicknessMm(comp?.thickness),
        kerfMm: Number(row.kerf_allowance ?? 1.5),
        spacingMm: Number(row.part_spacing ?? 5),
        borderMarginMm: Number(row.border_margin ?? 10),
        densityGcm3: density,
        price,
        priceBasis: basis,
        qty,
        partsPerSheetOverride:
          row.parts_per_sheet_override != null ? Number(row.parts_per_sheet_override) : null,
      });
      return r.blocked ? null : storeUnitPrice(r.unitPrice);
    }
    return null;
  };

  const handleSaveFormula = async (row: any, payload: MaterialFormulaSavePayload) => {
    setFormulaSaving(true);
    try {
      const sheetSave = payload.form === "Sheet";
      await bomService.updateBom(row.id, {
        ...(sheetSave
          ? {
              part_length: payload.part_length_mm ?? payload.length_per_piece_mm,
              part_width: payload.part_width_mm,
              part_spacing: payload.part_spacing,
              border_margin: payload.border_margin,
              parts_per_sheet_override: payload.parts_per_sheet_override ?? null,
            }
          : {
              cut_length: payload.length_per_piece_mm,
            }),
        facing_allowance: payload.facing_allowance,
        kerf_allowance: payload.kerf_allowance,
        cleanup_allowance: payload.cleanup_allowance,
        density_g_cm3: payload.density_g_cm3,
        price_per_kg: payload.price_per_kg,
        price_basis: payload.price_basis,
        min_reusable_mm: payload.min_reusable_mm,
        parts_per_billet: payload.parts_per_billet,
        ...(payload.block_mode != null ? { block_mode: payload.block_mode } : {}),
        bar_outer_diameter: payload.bar_outer_diameter,
        bar_inner_diameter: payload.bar_inner_diameter,
        stock_length_mm: payload.stock_length_mm,
        billet_x_mm: payload.billet_x_mm,
        billet_y_mm: payload.billet_y_mm,
        billet_z_mm: payload.billet_z_mm,
        raw_material_grade_spec: payload.material_grade,
        ...(payload.section_profile !== undefined
          ? { section_profile: payload.section_profile }
          : {}),
        ...(payload.section_area_mm2 !== undefined
          ? { section_area_mm2: payload.section_area_mm2 }
          : {}),
        base_unit_price: payload.base_unit_price,
        scrap_cost: payload.scrap_cost,
        formula_qty: payload.formula_qty,
        unit_price: payload.unit_price,
        unit_of_measure: "Pieces",
      });
      setFormulaRowId(null);
      toast.success("Formula price saved");
      fetchBom();
    } catch (err) {
      console.error(err);
      toast.error("Failed to save formula price");
    } finally {
      setFormulaSaving(false);
    }
  };

  const handleDeleteComponent = async (id: number | string) => {
    if (!confirm("Are you sure you want to remove this component?")) return;
    try {
      await bomService.deleteBom(Number(id));
      fetchBom();
      toast.success("BOM component deleted");
    } catch (err) {
      console.error(err);
      const message = (err as any)?.response?.data?.message || (err as any)?.message || "Failed to delete component.";
      toast.error(message);
    }
  };

  if (loading && bom.length === 0) {
    return <ItemTabSkeleton tab="bom" />;
  }

  // Same path for all lines: line cost = unit price × qty (live while editing).
  const totalBomCost = roundMoney2(
    (isExplodedView ? explodedBom : bom).reduce((sum: number, row: any) => {
      const editingThis = !isExplodedView && editingId === row.id;
      const qty = editingThis
        ? clampPieceQty(editForm.quantity)
        : Number(
            isExplodedView
              ? row.totalDemand ?? row.totalQuantity
              : row.quantityPerUnit ?? row.quantity ?? row.qty ?? 0
          ) || 0;
      const unit = editingThis
        ? Number(editForm.unit_price) || 0
        : Number(row.unitPrice ?? row.unit_cost ?? row.unitCost ?? 0) || 0;
      const includeCost = row.includeCostInBom !== false;
      return sum + (includeCost ? lineCost(unit, qty) : 0);
    }, 0)
  );
  const displayRows = isExplodedView ? explodedBom : bom;
  const bomItemCount = displayRows.length;
  const bomSortValue = (row: any, key: "name" | "category" | "qty" | "uom"): string | number => {
    if (key === "name") return String(row.componentItem?.itemName || row.component_name || row.itemName || "");
    if (key === "category") return String(bomComponentCategoryLabel(row.componentItem) || "");
    if (key === "qty") return Number(row.totalDemand ?? row.totalQuantity ?? row.quantityPerUnit ?? row.quantity ?? row.qty ?? 0);
    return String(row.unitOfMeasure || row.unit_of_measure || row.unit || "");
  };
  const bomQuery = rawMaterialPickerV2 ? bomSearch.trim().toLowerCase() : "";
  const viewRows: any[] = (displayRows as any[]).filter((row: any) =>
    `${bomSortValue(row, "name")} ${row.componentItem?.itemSubtitle ?? ""} ${bomSortValue(row, "category")}`
      .toLowerCase()
      .includes(bomQuery)
  );
  // Exploded view is a tree, so its order is kept.
  if (bomSort && !isExplodedView) {
    viewRows.sort((a, b) => {
      const x = bomSortValue(a, bomSort.key);
      const y = bomSortValue(b, bomSort.key);
      const diff = typeof x === "number" ? x - Number(y) : x.localeCompare(String(y), undefined, { numeric: true });
      return bomSort.asc ? diff : -diff;
    });
  }
  // Pagination: sirf V2 table mein; totals poori BOM par hi rehte hain.
  const bomTotalPages = rawMaterialPickerV2 ? Math.max(1, Math.ceil(viewRows.length / bomPageSize)) : 1;
  const bomCurrentPage = Math.min(bomPage, bomTotalPages);
  const bomPageStart = rawMaterialPickerV2 ? (bomCurrentPage - 1) * bomPageSize : 0;
  const bomPageRows: any[] = rawMaterialPickerV2 ? viewRows.slice(bomPageStart, bomPageStart + bomPageSize) : viewRows;
  const bomSortHead = (key: "name" | "category" | "qty" | "uom", label: string) => (
    <button
      type="button"
      disabled={isExplodedView}
      onClick={() => setBomSort((s) => ({ key, asc: s?.key === key ? !s.asc : true }))}
      data-active={bomSort?.key === key && !isExplodedView}
      className="bom-sort"
    >
      {label}
      {isExplodedView ? null : bomSort?.key !== key ? (
        <BomSortNone className="size-3 shrink-0 opacity-40" aria-hidden />
      ) : bomSort.asc ? (
        <BomSortAsc className="size-3 shrink-0" aria-hidden />
      ) : (
        <BomSortDesc className="size-3 shrink-0" aria-hidden />
      )}
    </button>
  );
  const bomTableMinWidth = rawMaterialPickerV2 ? "min-w-[1100px]" : "min-w-[1480px]";
  const bomActionsColClass = rawMaterialPickerV2
    ? "w-[11rem] min-w-[11rem] shrink-0"
    : "w-28 shrink-0";
  const showLegacyInlineCatalogAdd = Boolean(addingComponent && !rawMaterialPickerV2);

  const toggleCreateComponent = () => {
    if (rawMaterialPickerV2) {
      setCreateComponentOpen((open) => {
        if (open) setV2PickerCategory("");
        return !open;
      });
      return;
    }
    setAddingComponent((open) => !open);
    if (addingComponent) {
      setV2PickerCategory("");
    }
  };

  const createComponentButton = !isExplodedView ? (
    <button
      type="button"
      onClick={toggleCreateComponent}
      aria-expanded={rawMaterialPickerV2 ? createComponentOpen : addingComponent}
      className={`inline-flex items-center justify-center gap-2 h-9 px-4 rounded-[6px] font-semibold text-[13px] transition-colors shrink-0 ${
        (rawMaterialPickerV2 ? createComponentOpen : addingComponent)
          ? "text-[#A00000] bg-white border-2 border-[#A00000] shadow-sm hover:bg-[#FFF5F5]"
          : "text-white bg-[#A00000] hover:bg-[#8A0000]"
      }`}
    >
      <Plus
        className={`w-4 h-4 shrink-0 transition-transform ${
          (rawMaterialPickerV2 ? createComponentOpen : addingComponent) ? "rotate-45" : ""
        }`}
        strokeWidth={2.5}
        aria-hidden
      />
      Create Component
    </button>
  ) : null;

  return (
    <div className="bg-transparent flex flex-col min-h-[400px]" style={{ fontFamily: "Inter, sans-serif" }}>
      {shouldShowRootBomSuggestion({
        rawMaterialPickerV2,
        isExplodedView,
      }) && (
        <WholeBomSuggestionPanel
          itemId={item.id}
          assemblyQty={assemblyBuildQty}
          onAssemblyQtyChange={handleAssemblyQtyChange}
        />
      )}
      {!rawMaterialPickerV2 && (
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4 sm:mb-6">
          <div>
            <h3 className="text-xl font-bold text-[#0F172A]">BOM Components</h3>
            <p className="text-sm text-gray-500 mt-1">Bill of material of this production job</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsExplodedView(!isExplodedView)}
              className="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-full text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 shadow-sm transition-colors"
            >
              {isExplodedView ? <List className="w-4 h-4" /> : <Layers className="w-4 h-4" />}
              {isExplodedView ? "Flat View" : "Exploded View"}
            </button>
            {createComponentButton}
          </div>
        </div>
      )}

      <div
        className={
          rawMaterialPickerV2
            ? "w-full flex flex-col gap-4 min-w-0"
            : "flex flex-col lg:flex-row items-start gap-6"
        }
      >
        {!rawMaterialPickerV2 && (
          <div className="w-full lg:w-72 shrink-0 bg-white border border-gray-200 rounded-2xl p-4 shadow-sm flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-[#0F172A]">Internal BOM Notes</h4>
              <button
                type="button"
                onClick={handleSaveBomNotes}
                disabled={savingBomNotes}
                className="px-3 py-1 text-[13px] font-semibold rounded-[6px] text-white bg-[#A00000] hover:bg-[#8A0000] transition-colors disabled:opacity-50 inline-flex items-center gap-1"
              >
                {savingBomNotes ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                Save
              </button>
            </div>
            <p className="text-xs text-gray-400">
              General engineering and assembly notes for the Bill of Materials.
            </p>
            <textarea
              value={bomNotes}
              onChange={(e) => setBomNotes(e.target.value)}
              placeholder="Enter overall BOM notes..."
              rows={5}
              className="w-full p-2.5 text-xs border border-gray-200 rounded-xl focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none transition-colors"
            />
          </div>
        )}

        <div className="flex-1 w-full flex flex-col gap-4 min-w-0">
          {rawMaterialPickerV2 ? (
            <section className="relative z-20 rounded-[10px] border border-[#CBD5E1] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05),0_4px_16px_rgba(15,23,42,0.04)] overflow-visible">
              <BomTabSectionHeader
                title="BOM Components"
                subtitle="Bill of material for this production job"
                action={createComponentButton}
              />
              {createComponentOpen ? (
                <div className="p-3.5 sm:p-4">
                  <BomRawMaterialSizePicker
                    embedded
                    bomTabLayout
                    onInventoryCategoryChange={setV2PickerCategory}
                    onSelect={(cat) => {
                      void handleAddComponent(cat);
                    }}
                  />
                </div>
              ) : null}
            </section>
          ) : null}

          <div
            className={
              rawMaterialPickerV2
                ? "relative z-10 rounded-[10px] border border-[#CBD5E1] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05),0_4px_16px_rgba(15,23,42,0.04)] overflow-x-hidden flex flex-col"
                : undefined
            }
          >
            {rawMaterialPickerV2 ? (
              <BomTabSectionHeader
                title="BOM Items"
                subtitle="Components included in this bill of materials."
                iconSrc={bomItemsIcon}
                action={
                  <input
                    type="search"
                    aria-label="Search components"
                    placeholder="Search components..."
                    value={bomSearch}
                    onChange={(e) => setBomSearch(e.target.value)}
                    className="h-9 w-full rounded-[6px] border border-[#CBD5E1] bg-white px-3 text-[13px] outline-none focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] sm:w-72"
                  />
                }
              />
            ) : null}

            <div
              className={
                rawMaterialPickerV2
                  ? "bom-scroll"
                  : "overflow-x-auto -mx-2 px-2"
              }
            >

            {showLegacyInlineCatalogAdd ? (
              <div className="mb-6 p-5 bg-white rounded-xl border border-gray-200 shadow-sm space-y-4">
                <div className="grid grid-cols-1 lg:grid-cols-[1fr_140px_120px_auto] gap-4 items-end">
                  <div className="relative min-w-0">
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1.5">Search component</label>
                    {selectedComponent && !componentSuggestions.length ? (
                      <div className="flex items-center gap-3 min-h-[42px] rounded-lg border border-[#e6e4e2] bg-[#fafafa] px-3 py-2">
                        <div className="w-9 h-9 rounded-full overflow-hidden bg-gray-100 border border-gray-200 shrink-0 flex items-center justify-center">
                          {(() => {
                            const path = resolveBomRowCoverPath(selectedComponent, selectedComponent.itemImage);
                            const src = path ? getItemImageSrc(path) : null;
                            if (src && path && isImagePathNormalized(path)) {
                              return <img src={src} alt="" className="w-full h-full object-cover" />;
                            }
                            return (
                              <span className="text-[10px] font-bold text-gray-500">
                                {getSearchTitle(selectedComponent).slice(0, 2).toUpperCase()}
                              </span>
                            );
                          })()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-semibold text-[#0F172A] truncate">{getSearchTitle(selectedComponent)}</p>
                          {getSearchDescription(selectedComponent) ? (
                            <p className="text-[11px] text-[#A00000] truncate">{getSearchDescription(selectedComponent)}</p>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setNewComponentId("");
                            setComponentQuery("");
                          }}
                          className="text-[11px] font-semibold text-[#A00000] hover:underline shrink-0"
                        >
                          Change
                        </button>
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={componentQuery}
                        onChange={(e) => {
                          setComponentQuery(e.target.value);
                          setNewComponentId("");
                        }}
                        placeholder="Search by item name or description…"
                        className="w-full h-10 px-3 rounded-[6px] border border-[#CBD5E1] focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none text-sm"
                      />
                    )}
                    {componentSuggestions.length > 0 && (
                      <div className="absolute z-40 w-full bg-white border rounded-lg shadow-lg mt-1 max-h-56 overflow-y-auto">
                        {componentSuggestions.map((cat) => {
                          const coverPath = resolveBomRowCoverPath(cat, cat.itemImage);
                          const coverSrc = coverPath ? getItemImageSrc(coverPath) : null;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              className="w-full text-left px-3 py-2.5 hover:bg-gray-50 border-b border-gray-50 last:border-0 flex items-start gap-3"
                              onClick={() => pickComponent(cat)}
                            >
                              <div className="w-9 h-9 rounded-full overflow-hidden bg-gray-100 border border-gray-200 shrink-0 flex items-center justify-center">
                                {coverSrc && coverPath && isImagePathNormalized(coverPath) ? (
                                  <img src={coverSrc} alt="" className="w-full h-full object-cover" />
                                ) : (
                                  <span className="text-[10px] font-bold text-gray-500">
                                    {getSearchTitle(cat).slice(0, 2).toUpperCase()}
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-[13px] font-semibold text-[#0F172A] truncate">{getSearchTitle(cat)}</p>
                                {getSearchDescription(cat) ? (
                                  <p className="text-[11px] text-[#A00000] truncate">{getSearchDescription(cat)}</p>
                                ) : (cat as any).material_form ? (
                                  <p className="text-[11px] text-gray-500 truncate">{(cat as any).material_form}</p>
                                ) : null}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1.5">UOM</label>
                    {(selectedComponent as any)?.material_form === "Round Bar" ? (
                      <div
                        className="w-full h-10 px-3 rounded-lg border border-gray-200 bg-gray-100 flex items-center text-sm font-medium text-gray-700"
                        title="Round Bar formula lines use Pieces"
                      >
                        Pieces
                      </div>
                    ) : (
                      <select
                        value={normalizeUom(newComponentUom)}
                        onChange={(e) => {
                          const next = e.target.value;
                          setNewComponentUom(next);
                          if (isPiecesUom(next)) {
                            setNewComponentQty(Math.max(1, Math.round(Number(newComponentQty) || 1)));
                          }
                        }}
                        className="w-full h-10 px-3 rounded-[6px] border border-[#CBD5E1] focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none text-sm bg-white"
                      >
                        {BOM_UOM_OPTIONS.map((u) => (
                          <option key={u} value={u}>{u}</option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1.5">
                      {isPiecesUom(newComponentUom) ? "Pieces" : "Quantity"}
                    </label>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={newComponentQty}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        setNewComponentQty(Math.max(1, Math.round(n || 1)));
                      }}
                      className="w-full h-10 px-3 rounded-[6px] border border-[#CBD5E1] focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none text-sm"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => void handleAddComponent()}
                      disabled={!newComponentId}
                      className="h-10 px-5 rounded-lg bg-gray-900 text-white text-sm font-semibold hover:bg-gray-800 disabled:opacity-50 transition-colors"
                    >
                      Add
                    </button>
                    <button
                      onClick={() => {
                        setAddingComponent(false);
                        setV2PickerCategory("");
                        setNewComponentId("");
                        setNewComponentQty(1);
                        setNewComponentUom("Pieces");
                        setComponentQuery("");
                        setComponentSuggestions([]);
                        setNewCutLength("");
                        setNewBarDiameter("");
                        setNewInnerDiameter("");
                        setNewSectionProfile("");
                        setNewKerf(3);
                        setNewFacing(2);
                        setNewCleanupAllowance(3);
                        setNewBlockMode("discrete");
                      }}
                      className="h-10 px-4 rounded-lg bg-white border border-gray-300 text-gray-700 text-sm font-semibold hover:bg-gray-50 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>

                {selectedComponent && (selectedComponent as any).material_form === "Round Bar" && (
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 mt-3 bg-amber-50/70 border border-amber-200 rounded-xl">
                    <div>
                      <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                        Finished Part Length <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={newCutLength}
                          onChange={(e) => setNewCutLength(e.target.value)}
                          placeholder="0"
                          className="w-full h-10 px-3 pr-10 rounded-[6px] border border-[#CBD5E1] focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none text-sm bg-white"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                        Outer Diameter
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={newBarDiameter}
                          onChange={(e) => setNewBarDiameter(e.target.value)}
                          placeholder="0"
                          className="w-full h-10 px-3 pr-10 rounded-[6px] border border-[#CBD5E1] focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none text-sm bg-white"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                    <div className="flex flex-col justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setIsAllowanceModalForNew(true);
                          setAllowanceModalOpen(true);
                        }}
                        className="h-10 px-3.5 rounded-lg border border-amber-300 bg-white text-amber-800 hover:bg-amber-100/50 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-sm"
                      >
                        <Scissors size={14} className="text-amber-700" />
                        View Allowance ({newKerf}mm / {newFacing}mm)
                      </button>
                    </div>
                    <div className="flex flex-col justify-center">
                      <span className="text-[11px] text-gray-500 font-medium">Gross per piece:</span>
                      <span className="text-xs font-bold text-gray-800">
                        {((parseFloat(newCutLength) || 0) + newKerf + newFacing).toFixed(1)} mm
                      </span>
                    </div>
                  </div>
                )}

                {selectedComponent && (selectedComponent as any).material_form === "Hollow Bar" && (
                  <div className="grid grid-cols-1 md:grid-cols-5 gap-4 p-4 mt-3 bg-indigo-50/70 border border-indigo-200 rounded-xl">
                    <div>
                      <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                        Finished Part Length <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={newCutLength}
                          onChange={(e) => setNewCutLength(e.target.value)}
                          placeholder="0"
                          className="w-full h-10 px-3 pr-10 rounded-[6px] border border-[#CBD5E1] focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none text-sm bg-white"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                        Outer Diameter
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={newBarDiameter}
                          onChange={(e) => setNewBarDiameter(e.target.value)}
                          placeholder="0"
                          className="w-full h-10 px-3 pr-10 rounded-[6px] border border-[#CBD5E1] focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none text-sm bg-white"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                        Inner Diameter
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={newInnerDiameter}
                          onChange={(e) => setNewInnerDiameter(e.target.value)}
                          placeholder="0"
                          className="w-full h-10 px-3 pr-10 rounded-[6px] border border-[#CBD5E1] focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none text-sm bg-white"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                    <div className="flex flex-col justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setIsAllowanceModalForNew(true);
                          setAllowanceModalOpen(true);
                        }}
                        className="h-10 px-3.5 rounded-lg border border-indigo-300 bg-white text-indigo-800 hover:bg-indigo-100/50 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-sm"
                      >
                        <Scissors size={14} className="text-indigo-700" />
                        View Allowance ({newKerf}mm / {newFacing}mm)
                      </button>
                    </div>
                    <div className="flex flex-col justify-center">
                      <span className="text-[11px] text-gray-500 font-medium">Gross per piece:</span>
                      <span className="text-xs font-bold text-gray-800">
                        {((parseFloat(newCutLength) || 0) + newKerf + newFacing).toFixed(1)} mm
                      </span>
                    </div>
                  </div>
                )}

                {selectedComponent && (selectedComponent as any).material_form === "Hex" && (
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 mt-3 bg-pink-50/70 border border-pink-200 rounded-xl">
                    <div>
                      <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                        Finished Part Length <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={newCutLength}
                          onChange={(e) => setNewCutLength(e.target.value)}
                          placeholder="0"
                          className="w-full h-10 px-3 pr-10 rounded-[6px] border border-[#CBD5E1] focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none text-sm bg-white"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                        Section Profile (A/F)
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={newSectionProfile}
                          onChange={(e) => setNewSectionProfile(e.target.value)}
                          placeholder="0"
                          className="w-full h-10 px-3 pr-10 rounded-[6px] border border-[#CBD5E1] focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none text-sm bg-white"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                    <div className="flex flex-col justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setIsAllowanceModalForNew(true);
                          setAllowanceModalOpen(true);
                        }}
                        className="h-10 px-3.5 rounded-lg border border-pink-300 bg-white text-pink-800 hover:bg-pink-100/50 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-sm"
                      >
                        <Scissors size={14} className="text-pink-700" />
                        View Allowance ({newKerf}mm / {newFacing}mm)
                      </button>
                    </div>
                    <div className="flex flex-col justify-center">
                      <span className="text-[11px] text-gray-500 font-medium">Gross per piece:</span>
                      <span className="text-xs font-bold text-gray-800">
                        {((parseFloat(newCutLength) || 0) + newKerf + newFacing).toFixed(1)} mm
                      </span>
                    </div>
                  </div>
                )}

                {selectedComponent &&
                  ((selectedComponent as any).material_form === "Sheet" ||
                    (selectedComponent as any).material_form === "Sheet / Plate") && (
                    <div className="grid grid-cols-1 md:grid-cols-5 gap-4 p-4 mt-3 bg-emerald-50/70 border border-emerald-200 rounded-xl">
                      <div>
                        <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                          Finished Part Length <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={newPartLength}
                            onChange={(e) => setNewPartLength(e.target.value)}
                            placeholder="0"
                            className="w-full h-10 px-3 pr-10 rounded-[6px] border border-[#CBD5E1] focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none text-sm bg-white"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                          Finished Part Width <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={newPartWidth}
                            onChange={(e) => setNewPartWidth(e.target.value)}
                            placeholder="0"
                            className="w-full h-10 px-3 pr-10 rounded-[6px] border border-[#CBD5E1] focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none text-sm bg-white"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                          Sheet Thickness
                        </label>
                        <div className="w-full h-10 px-3 flex items-center rounded-lg border border-gray-200 bg-gray-50 text-xs font-medium text-gray-600">
                          {(selectedComponent as any)?.thickness ? `${(selectedComponent as any).thickness} mm` : "—"}
                        </div>
                      </div>
                      <div className="flex flex-col justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setIsAllowanceModalForNew(true);
                            setAllowanceModalOpen(true);
                          }}
                          className="h-10 px-3.5 rounded-lg border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100/50 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-sm"
                        >
                          <Scissors size={14} className="text-emerald-700" />
                          View Allowance ({newKerf}mm / {newSpacing}mm / {newBorderMargin}mm)
                        </button>
                      </div>
                      <div className="flex flex-col justify-center">
                        <span className="text-[11px] text-gray-500 font-medium">Gross Part Size:</span>
                        <span className="text-xs font-bold text-gray-800">
                          {newPartLength && newPartWidth
                            ? `${((parseFloat(newPartLength) || 0) + newSpacing).toFixed(1)} × ${((parseFloat(newPartWidth) || 0) + newSpacing).toFixed(1)} mm`
                            : "—"}
                        </span>
                      </div>
                    </div>
                  )}

                {selectedComponent &&
                  ((selectedComponent as any).material_form === "Block" ||
                    (selectedComponent as any).material_form === "Billet / Block / Flat") && (
                    <div className="grid grid-cols-1 md:grid-cols-5 gap-4 p-4 mt-3 bg-red-50/70 border border-red-200 rounded-xl">
                      <div>
                        <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                          Consumption Mode
                        </label>
                        <select
                          value={newBlockMode}
                          onChange={(e) => setNewBlockMode(e.target.value as "discrete" | "cut")}
                          className="w-full h-10 px-3 rounded-[6px] border border-[#CBD5E1] focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none text-xs font-medium bg-white"
                        >
                          <option value="discrete">Discrete Block (1 pc = 1 part)</option>
                          <option value="cut">Cut from Billet / Extrusion</option>
                        </select>
                      </div>
                      {newBlockMode === "cut" ? (
                        <div>
                          <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                            Finished Part Length <span className="text-red-500">*</span>
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={newCutLength}
                              onChange={(e) => setNewCutLength(e.target.value)}
                              placeholder="0"
                              className="w-full h-10 px-3 pr-10 rounded-[6px] border border-[#CBD5E1] focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none text-sm bg-white"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                            Catalog Dimensions (L×H×W)
                          </label>
                          <div className="w-full h-10 px-3 flex items-center rounded-lg border border-gray-200 bg-gray-50 text-xs font-medium text-gray-600 truncate">
                            {`${(selectedComponent as any)?.length || "—"} × ${(selectedComponent as any)?.height || "—"} × ${(selectedComponent as any)?.width || "—"} mm`}
                          </div>
                        </div>
                      )}
                      <div>
                        <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                          Clean-up Allowance
                        </label>
                        <div className="w-full h-10 px-3 flex items-center rounded-lg border border-gray-200 bg-gray-50 text-xs font-medium text-gray-600">
                          {newCleanupAllowance} mm
                        </div>
                      </div>
                      <div className="flex flex-col justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setIsAllowanceModalForNew(true);
                            setAllowanceModalOpen(true);
                          }}
                          className="h-10 px-3.5 rounded-lg border border-red-300 bg-white text-red-800 hover:bg-red-100/50 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-sm"
                        >
                          <Scissors size={14} className="text-red-700" />
                          View Allowance ({newCleanupAllowance}mm)
                        </button>
                      </div>
                      <div className="flex flex-col justify-center">
                        <span className="text-[11px] text-gray-500 font-medium">Gross per piece:</span>
                        <span className="text-xs font-bold text-gray-800">
                          {newBlockMode === "cut"
                            ? `${((parseFloat(newCutLength) || 0) + newKerf + newFacing).toFixed(1)} mm length`
                            : `${((parseFloat((selectedComponent as any)?.length) || 0) + 2 * newCleanupAllowance).toFixed(1)} × ${((parseFloat((selectedComponent as any)?.height) || 0) + 2 * newCleanupAllowance).toFixed(1)} × ${((parseFloat((selectedComponent as any)?.width) || 0) + 2 * newCleanupAllowance).toFixed(1)} mm`}
                        </span>
                      </div>
                    </div>
                  )}
              </div>
            ) : null}

            <div
              style={rawMaterialPickerV2 ? bomGridStyle : undefined}
              className={
                rawMaterialPickerV2
                  ? `bom-grid bg-white ${bomTableMinWidth}`
                  : "contents"
              }
            >
            <div
              {...(rawMaterialPickerV2 ? bomHeadProps : {})}
              className={`bom-head flex items-center px-3 sm:px-4 py-2.5 w-full ${
                rawMaterialPickerV2
                  ? "h-12 bg-white text-[13px] font-medium text-[#64748B] border-b border-[#E2E8F0]"
                  : `mb-2 ${bomTableMinWidth}`
              }`}
            >
              {rawMaterialPickerV2 ? (
                <div className="w-8 text-center shrink-0">#</div>
              ) : null}
              <div
                className={`flex-1 min-w-[220px] ${
                  rawMaterialPickerV2 ? "text-left pl-2" : ""
                }`}
              >
                {rawMaterialPickerV2 ? bomSortHead("name", "Component") : null}
              </div>
              {rawMaterialPickerV2 && (
                <div className="w-32 text-center shrink-0">{bomSortHead("category", "Category")}</div>
              )}
              <div
                className={`w-24 text-center shrink-0 ${
                  rawMaterialPickerV2 ? "" : "text-[11px] font-medium text-[#64748B]"
                }`}
              >
                Grade
              </div>
              <div
                className={`w-20 text-center shrink-0 ${
                  rawMaterialPickerV2 ? "" : "text-[11px] font-medium text-[#64748B]"
                }`}
                title="OD or billet X"
              >
                OD / X
              </div>
              <div
                className={`w-20 text-center shrink-0 ${
                  rawMaterialPickerV2 ? "" : "text-[11px] font-medium text-[#64748B]"
                }`}
                title="ID or billet Y"
              >
                ID / Y
              </div>
              <div
                className={`w-24 text-center shrink-0 ${
                  rawMaterialPickerV2 ? "" : "text-[11px] font-medium text-[#64748B]"
                }`}
                title="Stock length or billet Z"
              >
                Stock / Z
              </div>
              <div
                className={`w-20 text-center shrink-0 ${
                  rawMaterialPickerV2 ? "" : "text-[11px] font-medium text-[#64748B]"
                }`}
              >
                {bomSortHead("qty", isExplodedView ? "Total QTY" : "QTY")}
              </div>
              <div
                className={`w-24 text-center shrink-0 ${
                  rawMaterialPickerV2 ? "" : "text-[11px] font-medium text-[#64748B]"
                }`}
              >
                Reusable
              </div>
              <div
                className={`w-20 text-center shrink-0 ${
                  rawMaterialPickerV2 ? "" : "text-[11px] font-medium text-[#64748B]"
                }`}
              >
                Reorder
              </div>
              <div
                className={`w-24 text-center shrink-0 ${
                  rawMaterialPickerV2 ? "" : "text-[11px] font-medium text-[#64748B]"
                }`}
              >
                {bomSortHead("uom", "UOM")}
              </div>
              <div
                className={`w-32 text-center shrink-0 ${
                  rawMaterialPickerV2 ? "" : "text-[11px] font-medium text-[#64748B]"
                }`}
              >
                Unit Price
              </div>
              <div
                className={`w-28 text-center shrink-0 ${
                  rawMaterialPickerV2 ? "" : "text-[11px] font-medium text-[#64748B]"
                }`}
              >
                Status
              </div>
              <div
                className={`w-32 text-center shrink-0 min-w-[8rem] ${
                  rawMaterialPickerV2 ? "" : "text-[11px] font-medium text-[#64748B]"
                }`}
              >
                Notes
              </div>
              <div className={bomActionsColClass}>{rawMaterialPickerV2 ? "Actions" : null}</div>
            </div>

            <div
              className={`flex flex-col flex-1 ${
                rawMaterialPickerV2 ? "gap-0" : "gap-3 mb-6"
              }`}
            >
              {viewRows.length === 0 ? (
                <div
                  className={
                    rawMaterialPickerV2
                      ? "bg-white p-8 text-center text-[#6B7280] text-sm"
                      : "bg-white border border-gray-200 rounded-xl p-8 text-center text-gray-500"
                  }
                >
                  {bomQuery ? "No matching components." : "No components in BOM."}
                </div>
              ) : (
                bomPageRows.map((row: any, pageIndex: number) => {
                  const index = bomPageStart + pageIndex;
                  const isEditing = editingId === row.id && !isExplodedView;
                  const coverPath = resolveBomRowCoverPath(row.componentItem, row.itemImage);
                  const imgSrc = coverPath ? getItemImageSrc(coverPath) : null;
                  const itemName = row.componentItem?.itemName || row.component_name || row.itemName || `Item #${row.componentItemId}`;
                  const itemSubtitle = String(row.componentItem?.itemSubtitle || "").trim();
                  const invCat = String(row.componentItem?.inventory_category || "").trim();
                  const useInventoryV2BomLabels =
                    rawMaterialPickerV2 ||
                    invCat === RAW_MATERIAL_CATEGORY ||
                    invCat === TOOLING_CATEGORY;
                  const displayLines = useInventoryV2BomLabels
                    ? bomComponentDisplayLines(row.componentItem, itemName)
                    : { title: itemName, subtitle: "" };
                  const displayTitle = displayLines.title;
                  const catalogSecondary = displayLines.subtitle;
                  const categoryLabel = rawMaterialPickerV2
                    ? bomComponentCategoryLabel(row.componentItem)
                    : "";
                  const qty = isExplodedView
                    ? (row.totalDemand ?? row.totalQuantity ?? 0)
                    : (row.quantityPerUnit ?? row.quantity ?? row.qty ?? 0);
                  const uom = row.unitOfMeasure || row.unit_of_measure || row.unit || "—";
                  const unitPriceRaw = Number(row.unitPrice ?? row.unit_cost ?? row.unitCost ?? 0) || 0;
                  const isIncluded = row.includeCostInBom !== false && Number(qty) > 0;
                  const rowKey = row.id ?? `${row.componentItemId}-${index}`;

                  const isToolingRow = Boolean(row.isToolingComponent);
                  const isConsumablesRow = Boolean(
                    row.isConsumablesComponent ||
                      row.componentItem?.inventory_category === "Consumables & Hardware"
                  );
                  // Prefer API form flags / material_form — never infer Block from cleanup defaults.
                  const formName = String((row.componentItem as any)?.material_form || row.material_form || "");
                  const isHexRow = Boolean(row.isHex || isHexMaterialForm(formName));
                  const isHollowBarRow = Boolean(
                    !isHexRow && (row.isHollowBar || formName === "Hollow Bar")
                  );
                  const isRoundBarRow = Boolean(
                    !isHexRow && !isHollowBarRow && (row.isRoundBar || formName === "Round Bar")
                  );
                  const isSheetRow = Boolean(
                    !isHexRow &&
                      !isHollowBarRow &&
                      !isRoundBarRow &&
                      (row.isSheet || formName === "Sheet" || formName === "Sheet / Plate")
                  );
                  const sheetCatalogDims = sheetCatalogDimensionsMm(row.componentItem);
                  const isBlockRow = Boolean(
                    !isHexRow &&
                      !isHollowBarRow &&
                      !isRoundBarRow &&
                      !isSheetRow &&
                      (row.isBlock || formName === "Block" || formName === "Billet / Block / Flat")
                  );
                  const isFormulaFormRow =
                    isRoundBarRow || isHollowBarRow || isBlockRow || isHexRow || isSheetRow;
                  const hasFormulaPrice =
                    isFormulaFormRow &&
                    (row.price_per_kg != null || row.hasCustomUnitPrice);
                  const effectiveQty = isEditing
                    ? clampPieceQty(editForm.quantity)
                    : Number(qty) || 0;
                  const effectiveUnit = isEditing
                    ? Number(editForm.unit_price) || 0
                    : unitPriceRaw;
                  const rowLineCost = roundMoney2(lineCost(effectiveUnit, effectiveQty));
                  const perPieceLabel = hasFormulaPrice
                    ? `£${unitPriceRaw.toLocaleString("en-GB", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 4,
                      })} / piece`
                    : null;
                  const unitPrice = formatItemCurrency(unitPriceRaw);
                  const lineCostLabel = formatItemCurrency(rowLineCost);
                  const lineCostTitle = hasFormulaPrice
                    ? `${lineCostLabel} = ${perPieceLabel} × ${effectiveQty}`
                    : `Line cost ${lineCostLabel} = unit × qty`;

                  const gradeDisplay =
                    row.material_grade ||
                    row.rawOverrides?.material_grade_spec ||
                    (row.componentItem as any)?.material_grade ||
                    null;
                  const odDisplay = isBlockRow
                    ? row.billet_x_mm ?? (row.componentItem as any)?.length ?? null
                    : isHexRow
                      ? row.sectionProfile ??
                        row.section_profile ??
                        (row.componentItem as any)?.section_profile ??
                        null
                      : row.bar_outer_diameter != null
                        ? row.bar_outer_diameter
                        : row.componentItem?.outer_diameter != null
                          ? row.componentItem.outer_diameter
                          : null;
                  const idOrYDisplay = isBlockRow
                    ? row.billet_y_mm ?? (row.componentItem as any)?.width ?? null
                    : isHollowBarRow
                      ? row.bar_inner_diameter ??
                        (row.componentItem as any)?.inner_diameter ??
                        null
                      : null;
                  const stockOrZDisplay = isBlockRow
                    ? row.billet_z_mm ?? (row.componentItem as any)?.height ?? null
                    : row.stock_length_mm != null
                      ? row.stock_length_mm
                      : (row.componentItem as any)?.stock_length != null
                      ? (row.componentItem as any).stock_length
                      : null;

                  return (
                  <Fragment key={rowKey}>
                    <div
                      className={`bom-row flex items-center p-3 w-full ${
                        rawMaterialPickerV2
                          ? "border-b border-[#E2E8F0] last:border-b-0 bg-white py-4 transition-colors hover:bg-[#F8FAFC]"
                          : `bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition-shadow ${bomTableMinWidth}`
                      }`}
                    >
                      {rawMaterialPickerV2 ? (
                        <div className="w-8 text-center text-sm font-semibold text-[#6B7280] shrink-0 tabular-nums">
                          {index + 1}
                        </div>
                      ) : null}
                      <div className="flex items-center gap-4 flex-1 min-w-[240px]">
                        <div
                          className={`w-12 h-12 flex items-center justify-center overflow-hidden shrink-0 ${
                            rawMaterialPickerV2
                              ? "rounded-full bg-[#EFEFEF] border border-[#E8E8E8]"
                              : "rounded-lg bg-gray-100 border border-gray-200"
                          }`}
                        >
                          {imgSrc && coverPath && isImagePathNormalized(coverPath) ? (
                            <img src={imgSrc} alt={itemName} className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-[11px] font-bold text-gray-500 uppercase px-1 text-center leading-tight">
                              {(itemName || "IT").slice(0, 2)}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <h4
                            className="text-sm font-semibold text-[#0F172A] leading-snug"
                            title={displayTitle}
                          >
                            {displayTitle}
                          </h4>
                          {rawMaterialPickerV2 && catalogSecondary ? (
                            <p className="text-xs text-[#A00000] mt-0.5 leading-snug" title={catalogSecondary}>
                              {catalogSecondary}
                            </p>
                          ) : null}
                          {!rawMaterialPickerV2 && (
                            <div className="flex items-center gap-2 mt-0.5">
                              {isRoundBarRow && (
                                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 shrink-0">
                                  Round Bar
                                </span>
                              )}
                              {isHollowBarRow && (
                                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-100 text-indigo-800 shrink-0">
                                  Hollow Bar
                                </span>
                              )}
                              {isHexRow && (
                                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-pink-100 text-pink-800 shrink-0">
                                  Hex
                                </span>
                              )}
                              {isSheetRow && (
                                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 shrink-0">
                                  Sheet
                                </span>
                              )}
                              {isBlockRow && (
                                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 text-red-800 shrink-0">
                                  Block
                                </span>
                              )}
                            </div>
                          )}
                          {isBlockRow || isRoundBarRow || isHollowBarRow ? (
                            !rawMaterialPickerV2 && itemSubtitle ? (
                              <p className="text-xs text-[#A00000] truncate" title={itemSubtitle}>
                                {itemSubtitle}
                              </p>
                            ) : null
                          ) : isSheetRow ? (
                            <p className="text-xs text-gray-600 truncate">
                              {row.part_length && row.part_width
                                ? `Part: ${row.part_length}×${row.part_width} mm | Gross: ${
                                    row.calculated_gross_length ||
                                    (Number(row.part_length) + Number(row.part_spacing ?? 5))
                                  }×${
                                    row.calculated_gross_width ||
                                    (Number(row.part_width) + Number(row.part_spacing ?? 5))
                                  } mm`
                                : ""}
                              {(row.componentItem as any)?.thickness
                                ? ` | Thk: ${(row.componentItem as any).thickness} mm`
                                : (row.componentItem as any)?.material_grade
                                ? ` | ${(row.componentItem as any).material_grade}`
                                : ""}
                              {row.calculated_weight_kg ? ` | ${row.calculated_weight_kg} kg/pc` : ""}
                            </p>
                          ) : isHexRow ? (
                            <p className="text-xs text-gray-600 truncate">
                              {row.cut_length ? `Cut: ${row.cut_length}mm | Gross: ${row.calculated_gross_length || (Number(row.cut_length) + Number(row.kerf_allowance || 3) + Number(row.facing_allowance || 2))}mm` : ""}
                              {row.sectionProfile != null || row.section_profile != null
                                ? ` | A/F: ${row.sectionProfile ?? row.section_profile}mm`
                                : (row.componentItem as any)?.section_profile != null
                                ? ` | A/F: ${(row.componentItem as any).section_profile}mm`
                                : ""}
                              {row.calculated_weight_kg ? ` | ${row.calculated_weight_kg} kg/pc` : ""}
                            </p>
                          ) : itemSubtitle ? (
                            <p className="text-xs text-[#A00000] truncate" title={itemSubtitle}>{itemSubtitle}</p>
                          ) : null}
                          {isEditing && isBlockRow && (
                            <div className="flex items-center gap-1.5 mt-1.5">
                              <span className="text-[11px] text-gray-500 font-medium">Clean-up:</span>
                              <input
                                type="number"
                                min={0}
                                step="any"
                                value={editForm.cleanup_allowance}
                                onChange={(e) =>
                                  setEditForm({ ...editForm, cleanup_allowance: Number(e.target.value) })
                                }
                                className="w-16 h-7 px-1.5 text-center bg-gray-100 rounded text-xs font-medium text-gray-900 border-none focus:ring-1 focus:ring-[#BF0B1B]"
                                placeholder="3 mm"
                              />
                              <span className="text-[11px] text-gray-400">mm</span>
                              {editForm.block_mode === "cut" && (
                                <>
                                  <span className="text-[11px] text-gray-500 font-medium ml-2">Cut:</span>
                                  <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    value={editForm.cut_length}
                                    onChange={(e) => setEditForm({ ...editForm, cut_length: e.target.value })}
                                    className="w-16 h-7 px-1.5 text-center bg-gray-100 rounded text-xs font-medium text-gray-900 border-none focus:ring-1 focus:ring-[#BF0B1B]"
                                    placeholder="mm"
                                  />
                                  <span className="text-[11px] text-gray-400">mm</span>
                                </>
                              )}
                            </div>
                          )}
                          {isEditing && isHexRow && (
                            <div className="flex items-center gap-1.5 mt-1.5">
                              <span className="text-[11px] text-gray-500 font-medium">Cut Length:</span>
                              <input
                                type="number"
                                min={0}
                                step="any"
                                value={editForm.cut_length}
                                onChange={(e) => setEditForm({ ...editForm, cut_length: e.target.value })}
                                className="w-20 h-7 px-1.5 text-center bg-gray-100 rounded text-xs font-medium text-gray-900 border-none focus:ring-1 focus:ring-[#BF0B1B]"
                                placeholder="Cut mm"
                              />
                              <span className="text-[11px] text-gray-400">mm</span>
                              <span className="text-[11px] text-gray-500 font-medium ml-2">A/F:</span>
                              <input
                                type="number"
                                min={0}
                                step="any"
                                value={editForm.section_profile}
                                onChange={(e) => setEditForm({ ...editForm, section_profile: e.target.value })}
                                className="w-16 h-7 px-1.5 text-center bg-gray-100 rounded text-xs font-medium text-gray-900 border-none focus:ring-1 focus:ring-[#BF0B1B]"
                                placeholder="A/F mm"
                              />
                              <span className="text-[11px] text-gray-400">mm</span>
                            </div>
                          )}
                          {isEditing && isSheetRow && (
                            <div className="flex items-center gap-1.5 mt-1.5">
                              <span className="text-[11px] text-gray-500 font-medium">Part L:</span>
                              <input
                                type="number"
                                min={0}
                                step="any"
                                value={editForm.part_length}
                                onChange={(e) => setEditForm({ ...editForm, part_length: e.target.value })}
                                className="w-16 h-7 px-1.5 text-center bg-gray-100 rounded text-xs font-medium text-gray-900 border-none focus:ring-1 focus:ring-[#BF0B1B]"
                                placeholder="L mm"
                              />
                              <span className="text-[11px] text-gray-500 font-medium">W:</span>
                              <input
                                type="number"
                                min={0}
                                step="any"
                                value={editForm.part_width}
                                onChange={(e) => setEditForm({ ...editForm, part_width: e.target.value })}
                                className="w-16 h-7 px-1.5 text-center bg-gray-100 rounded text-xs font-medium text-gray-900 border-none focus:ring-1 focus:ring-[#BF0B1B]"
                                placeholder="W mm"
                              />
                              <span className="text-[11px] text-gray-400">mm</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {rawMaterialPickerV2 && (
                        <div className="w-32 px-1 flex justify-center shrink-0">
                          <span
                            data-cat={categoryLabel}
                            className="rounded-full border border-[#E2E8F0] px-2.5 py-0.5 text-center text-xs font-semibold leading-snug text-[#0F172A]"
                            title={categoryLabel}
                          >
                            {categoryLabel}
                          </span>
                        </div>
                      )}

                      <div className="w-24 px-1 flex justify-center">
                        {isFormulaFormRow ? (
                          isEditing ? (
                            <input
                              type="text"
                              value={editForm.material_grade}
                              onChange={(e) =>
                                setEditForm({ ...editForm, material_grade: e.target.value })
                              }
                              className="w-full h-9 px-1.5 text-center bg-gray-100 rounded-lg text-xs font-medium text-gray-900 border-none focus:ring-2 focus:ring-[#BF0B1B]"
                              title="Material grade (BOM override)"
                            />
                          ) : (
                            <div
                              className={`${bomDataCellClass(rawMaterialPickerV2)} px-1 truncate`}
                              title={gradeDisplay || undefined}
                            >
                              {gradeDisplay || "—"}
                            </div>
                          )
                        ) : (
                          <div className={bomDataCellClass(rawMaterialPickerV2, true)}>—</div>
                        )}
                      </div>

                      <div className="w-20 px-1 flex justify-center">
                        {isFormulaFormRow ? (
                          <div className={bomDataCellClass(rawMaterialPickerV2)}>
                            {odDisplay != null ? `${odDisplay}` : "—"}
                          </div>
                        ) : (
                          <div className={bomDataCellClass(rawMaterialPickerV2, true)}>—</div>
                        )}
                      </div>

                      <div className="w-20 px-1 flex justify-center">
                        {isHollowBarRow || isBlockRow ? (
                          <div className={bomDataCellClass(rawMaterialPickerV2)}>
                            {idOrYDisplay != null ? `${idOrYDisplay}` : "—"}
                          </div>
                        ) : (
                          <div className={bomDataCellClass(rawMaterialPickerV2, true)}>—</div>
                        )}
                      </div>

                      <div className="w-24 px-1 flex justify-center">
                        {isRoundBarRow || isHollowBarRow || isBlockRow || isHexRow ? (
                          isEditing && (isRoundBarRow || isHollowBarRow || isHexRow) ? (
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={editForm.stock_length_mm}
                              onChange={(e) =>
                                setEditForm({ ...editForm, stock_length_mm: e.target.value })
                              }
                              className="w-full h-9 text-center bg-gray-100 rounded-lg text-xs font-medium text-gray-900 border-none focus:ring-2 focus:ring-[#BF0B1B]"
                              title="Stock length mm"
                            />
                          ) : (
                            <div className={bomDataCellClass(rawMaterialPickerV2)}>
                              {stockOrZDisplay != null ? `${stockOrZDisplay}` : "—"}
                            </div>
                          )
                        ) : (
                          <div className={bomDataCellClass(rawMaterialPickerV2, true)}>—</div>
                        )}
                      </div>

                      <div className="w-20 px-1 flex justify-center">
                        {isEditing ? (
                          <input
                            type="number"
                            min={1}
                            step={1}
                            inputMode="numeric"
                            value={editForm.quantity}
                            onChange={(e) => {
                              const nextQty = clampPieceQty(e.target.value);
                              const recomputed = hasFormulaPrice
                                ? recomputeFormulaPriceForQty(row, nextQty)
                                : null;
                              setEditForm({
                                ...editForm,
                                quantity: nextQty,
                                ...(recomputed != null ? { unit_price: recomputed } : {}),
                              });
                            }}
                            className={bomDataCellInputClass(rawMaterialPickerV2)}
                            title="Quantity (whole number ≥ 1)"
                          />
                        ) : (
                          <div className={bomDataCellClass(rawMaterialPickerV2)}>{qty}</div>
                        )}
                      </div>

                      <div className="w-24 px-1 flex justify-center">
                        <div
                          className={bomDataCellClass(rawMaterialPickerV2)}
                          title={
                            isToolingRow
                              ? "From Tooling item (read-only on BOM)"
                              : "Reusable applies only to Tooling"
                          }
                        >
                          {isToolingRow
                            ? row.componentItem?.tooling_regrindable
                              ? "Yes"
                              : "No"
                            : "—"}
                        </div>
                      </div>
                      <div className="w-20 px-1 flex justify-center">
                        <div
                          className={bomDataCellClass(rawMaterialPickerV2)}
                          title={
                            isConsumablesRow
                              ? "From Consumables item (read-only on BOM)"
                              : "Reorder applies only to Consumables & Hardware"
                          }
                        >
                          {isConsumablesRow
                            ? row.componentItem?.consumables_reorderable
                              ? "Yes"
                              : "No"
                            : "—"}
                        </div>
                      </div>

                      <div className="w-24 px-1 flex justify-center">
                        {isFormulaFormRow ? (
                          <div
                            className={bomDataCellClass(rawMaterialPickerV2)}
                            title="Formula lines use Pieces (locked)"
                          >
                            Pieces
                          </div>
                        ) : isEditing ? (
                          <select
                            value={normalizeUom(editForm.unit_of_measure)}
                            onChange={(e) => {
                              const next = e.target.value;
                              setEditForm({
                                ...editForm,
                                unit_of_measure: next,
                                quantity: isPiecesUom(next)
                                  ? Math.max(1, Math.round(Number(editForm.quantity) || 1))
                                  : editForm.quantity,
                              });
                            }}
                            className="w-full h-9 text-center bg-gray-100 rounded-lg text-sm font-medium text-gray-900 border-none focus:ring-2 focus:ring-[#BF0B1B]"
                          >
                            {BOM_UOM_OPTIONS.map((u) => (
                              <option key={u} value={u}>{u}</option>
                            ))}
                            {!BOM_UOM_OPTIONS.includes(normalizeUom(editForm.unit_of_measure)) &&
                              editForm.unit_of_measure ? (
                              <option value={editForm.unit_of_measure}>{editForm.unit_of_measure}</option>
                            ) : null}
                          </select>
                        ) : (
                          <div className={bomDataCellClass(rawMaterialPickerV2)}>
                            {normalizeUom(uom)}
                          </div>
                        )}
                      </div>

                      <div
                        className="w-32 px-1 flex flex-col justify-center items-center gap-0.5"
                        title={lineCostTitle}
                      >
                        {isEditing && !row.isTemporary ? (
                          <>
                            <div className="text-[14px] font-semibold text-[#0F172A] text-center">
                              {lineCostLabel}
                            </div>
                            <input
                              type="number"
                              min="0"
                              step={hasFormulaPrice ? "0.0001" : "0.01"}
                              value={editForm.unit_price}
                              onChange={(e) => setEditForm({ ...editForm, unit_price: e.target.value })}
                              className="w-full h-8 text-center bg-gray-100 rounded-lg text-xs font-medium text-gray-900 border-none focus:ring-2 focus:ring-[#BF0B1B]"
                              title={`Per-piece unit price. ${lineCostTitle}`}
                            />
                            <span className="text-[10px] text-gray-500">
                              {hasFormulaPrice ? "per piece" : "unit price"}
                            </span>
                            {hasFormulaPrice &&
                            row.formula_qty != null &&
                            Number(row.formula_qty) > 0 ? (
                              <span className="text-[10px] text-amber-800">
                                calculated at Qty {Number(row.formula_qty)}
                              </span>
                            ) : null}
                            {row.hasCustomUnitPrice ||
                            Number(editForm.unit_price) !== Number(editForm.catalogUnitPrice) ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setEditForm({ ...editForm, unit_price: editForm.catalogUnitPrice })
                                }
                                className="text-[10px] font-semibold text-[#A00000] hover:underline"
                              >
                                Reset to catalog ({formatItemCurrency(editForm.catalogUnitPrice)})
                              </button>
                            ) : (
                              <span className="text-[10px] text-gray-400">Catalog price</span>
                            )}
                          </>
                        ) : (
                          <div className="text-[14px] font-semibold text-[#0F172A] text-center">
                            {lineCostLabel}
                            {hasFormulaPrice ? (
                              <span className="block text-[10px] font-medium text-gray-500">
                                {perPieceLabel}
                                {row.formula_qty != null && Number(row.formula_qty) > 0 ? (
                                  <span className="block text-[10px] text-amber-800">
                                    calculated at Qty {Number(row.formula_qty)}
                                  </span>
                                ) : null}
                              </span>
                            ) : effectiveQty > 1 ? (
                              <span className="block text-[10px] font-medium text-gray-500">
                                {unitPrice} × {effectiveQty}
                              </span>
                            ) : null}
                            {row.hasCustomUnitPrice ? (
                              <span className="block text-[10px] font-medium text-[#A00000]">Custom</span>
                            ) : null}
                          </div>
                        )}
                      </div>

                      <div className="w-28 px-1 flex justify-center">
                        {isIncluded ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-100 text-green-700 text-xs font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-green-600"></span>
                            Included
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                              rawMaterialPickerV2
                                ? "bg-amber-50 text-amber-800"
                                : "bg-red-50 text-red-700"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                rawMaterialPickerV2 ? "bg-amber-600" : "bg-red-600"
                              }`}
                            />
                            Not Included
                          </span>
                        )}
                      </div>

                      <div className="w-32 px-1 flex justify-center shrink-0 min-w-[8rem]">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editForm.notes}
                            onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                            placeholder="Add notes…"
                            className={bomDataCellInputClass(rawMaterialPickerV2)}
                          />
                        ) : rawMaterialPickerV2 ? (
                          <BomNote
                            name={displayTitle}
                            note={row.notes || ""}
                            disabled={isExplodedView}
                            onSave={async (notes) => {
                              try {
                                await bomService.updateBom(row.id, { notes });
                                await fetchBom();
                                toast.success("Note saved");
                                return true;
                              } catch (err) {
                                console.error(err);
                                toast.error("Failed to save note");
                                return false;
                              }
                            }}
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (isExplodedView) return;
                              startEditingRow(row, qty, uom);
                            }}
                            className={`${bomDataCellClass(rawMaterialPickerV2, !row.notes)} justify-start px-3 text-left overflow-hidden text-ellipsis whitespace-nowrap ${
                              isExplodedView ? "cursor-default" : "hover:bg-[#E4E4E4] cursor-text"
                            } ${row.notes ? "text-[#0F172A]" : "text-[#9CA3AF]"}`}
                            title={row.notes || "Click to add notes"}
                          >
                            {row.notes || (rawMaterialPickerV2 ? "Add Note" : "Add notes…")}
                          </button>
                        )}
                      </div>

                      <div
                        className={`${bomActionsColClass} flex justify-end items-center gap-1 flex-nowrap pr-1`}
                      >
                        {rawMaterialPickerV2 ? (
                          <BomRowActions
                            actions={[
                              {
                                label: "Suggestion",
                                icon: <Lightbulb />,
                                enabled: shouldShowPerLineBomSuggestion({ isExplodedView, isFormulaFormRow }),
                                active: suggestionRowId === row.id && suggestionExpanded,
                                onClick: () => {
                                  if (suggestionRowId === row.id) {
                                    setSuggestionExpanded((e) => !e);
                                  } else {
                                    setSuggestionRowId(row.id);
                                    setSuggestionExpanded(true);
                                    setFormulaRowId(null);
                                  }
                                },
                              },
                              {
                                label: "Formula",
                                icon: <Calculator />,
                                enabled: shouldShowPerLineBomSuggestion({ isExplodedView, isFormulaFormRow }),
                                active: formulaRowId === row.id,
                                onClick: () => {
                                  setFormulaRowId(formulaRowId === row.id ? null : row.id);
                                  if (formulaRowId !== row.id) setSuggestionRowId(null);
                                },
                              },
                              {
                                label: "Allowance",
                                icon: <Scissors />,
                                enabled: isRoundBarRow || isHollowBarRow || isHexRow || isSheetRow || isBlockRow,
                                onClick: () => {
                                  setActiveAllowanceRow(row);
                                  setIsAllowanceModalForNew(false);
                                  setAllowanceModalOpen(true);
                                },
                              },
                              isEditing
                                ? { label: "Save", icon: <Save />, enabled: true, tone: "ok", onClick: () => handleUpdateComponent(row.id) }
                                : { label: "Edit", icon: <Edit2 />, enabled: !isExplodedView, onClick: () => startEditingRow(row, qty, uom) },
                              isEditing
                                ? { label: "Cancel", icon: <X />, enabled: true, onClick: () => setEditingId(null) }
                                : { label: "Delete", icon: <Trash2 />, enabled: !isExplodedView, tone: "danger", onClick: () => handleDeleteComponent(row.id) },
                            ]}
                          />
                        ) : (
                          <>
                        {shouldShowPerLineBomSuggestion({
                          isExplodedView,
                          isFormulaFormRow,
                        }) &&
                          bom.length >= 1 && (
                          <>
                          <button
                            type="button"
                            onClick={() => {
                              if (suggestionRowId === row.id) {
                                setSuggestionExpanded((e) => !e);
                              } else {
                                setSuggestionRowId(row.id);
                                setSuggestionExpanded(true);
                                setFormulaRowId(null);
                              }
                            }}
                            className={`p-1.5 rounded-lg transition-colors shrink-0 border ${
                              suggestionRowId === row.id && suggestionExpanded
                                ? "text-sky-900 bg-sky-100 border-sky-400"
                                : "text-sky-800 hover:bg-sky-50 border-sky-300/80"
                            }`}
                            title="Suggestion (after BOM line is saved)"
                            aria-label="Suggestion"
                            aria-expanded={suggestionRowId === row.id && suggestionExpanded}
                          >
                            <Lightbulb size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFormulaRowId(formulaRowId === row.id ? null : row.id);
                              if (formulaRowId !== row.id) setSuggestionRowId(null);
                            }}
                            className={`p-1.5 rounded-lg transition-colors shrink-0 border ${
                              formulaRowId === row.id
                                ? rawMaterialPickerV2
                                  ? "text-[#A00000] bg-[#F4D5D5] border-[#A00000]/40"
                                  : "text-amber-900 bg-amber-100 border-amber-400"
                                : rawMaterialPickerV2
                                  ? "text-[#0F172A] hover:bg-[#F9FAFB] border-[#E4E4E4]"
                                  : "text-amber-800 hover:bg-amber-50 border-amber-300/80"
                            }`}
                            title="Formula"
                            aria-label="Formula"
                          >
                            <Calculator size={15} />
                          </button>
                          </>
                        )}
                        {(isRoundBarRow || isHollowBarRow || isHexRow || isSheetRow || isBlockRow) && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveAllowanceRow(row);
                              setIsAllowanceModalForNew(false);
                              setAllowanceModalOpen(true);
                            }}
                            className={`p-1.5 rounded-lg transition-colors shrink-0 border ${
                              isBlockRow
                                ? "text-red-700 hover:bg-red-50 border-red-200/70"
                                : isSheetRow
                                ? "text-emerald-700 hover:bg-emerald-50 border-emerald-200/70"
                                : isHexRow
                                ? "text-pink-700 hover:bg-pink-50 border-pink-200/70"
                                : isHollowBarRow
                                ? "text-indigo-700 hover:bg-indigo-50 border-indigo-200/70"
                                : "text-amber-700 hover:bg-amber-50 border-amber-200/70"
                            }`}
                            title="Allowance"
                            aria-label="Allowance"
                          >
                            <Scissors size={15} />
                          </button>
                        )}
                        {!isExplodedView && (
                          isEditing ? (
                            <>
                              <button onClick={() => handleUpdateComponent(row.id)} className="text-green-600 hover:bg-green-50 p-1.5 rounded-lg transition-colors shrink-0" title="Save"><Save className="w-4 h-4" /></button>
                              <button onClick={() => setEditingId(null)} className="text-gray-500 hover:bg-gray-100 p-1.5 rounded-lg transition-colors shrink-0" title="Cancel"><X className="w-4 h-4" /></button>
                            </>
                          ) : (
                            <>
                              <button
                                onClick={() => startEditingRow(row, qty, uom)}
                                className="text-gray-500 hover:text-[#0F172A] hover:bg-gray-100 p-1.5 rounded-lg transition-colors shrink-0"
                                title="Edit"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button onClick={() => handleDeleteComponent(row.id)} className="text-[#BF0B1B] hover:bg-red-50 p-1.5 rounded-lg transition-colors shrink-0" title="Delete">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )
                        )}
                          </>
                        )}
                      </div>
                    </div>
                    {isFormulaFormRow && formulaRowId === row.id && !isExplodedView && (
                      <div className={`${bomTableMinWidth} px-3 sm:px-4 pb-2 bg-white border-b border-[#F0F0F0]`}>
                      <MaterialFormulaPanel
                        bomV2Layout={rawMaterialPickerV2}
                        open
                        form={
                          (isSheetRow
                            ? "Sheet"
                            : isHollowBarRow
                              ? "Hollow Bar"
                              : isBlockRow
                                ? "Billet"
                                : isHexRow
                                  ? "Hex"
                                  : "Round Bar") as MaterialFormKind
                        }
                        partLengthMm={Number(row.part_length ?? 0)}
                        partWidthMm={Number(row.part_width ?? 0)}
                        sheetLengthMm={sheetCatalogDims.sheetLengthMm}
                        sheetWidthMm={sheetCatalogDims.sheetWidthMm}
                        thicknessRaw={(row.componentItem as any)?.thickness ?? null}
                        spacingMm={Number(row.part_spacing ?? 5)}
                        borderMarginMm={Number(row.border_margin ?? 10)}
                        partsPerSheetOverride={
                          row.parts_per_sheet_override != null
                            ? Number(row.parts_per_sheet_override)
                            : null
                        }
                        sectionProfileRaw={
                          row.sectionProfile ??
                          row.section_profile ??
                          (row.componentItem as any)?.section_profile ??
                          null
                        }
                        sectionAreaMm2={
                          row.section_area_mm2 != null
                            ? Number(row.section_area_mm2)
                            : row.sectionAreaMm2 != null
                              ? Number(row.sectionAreaMm2)
                              : null
                        }
                        qty={
                          isEditing
                            ? clampPieceQty(editForm.quantity)
                            : clampPieceQty(qty)
                        }
                        odMm={Number(
                          row.bar_outer_diameter ??
                            row.componentItem?.outer_diameter ??
                            0
                        )}
                        idMm={Number(
                          row.bar_inner_diameter ??
                            (row.componentItem as any)?.inner_diameter ??
                            0
                        )}
                        wallMm={
                          row.wall_thickness != null
                            ? Number(row.wall_thickness)
                            : (row.componentItem as any)?.wall_thickness != null
                              ? Number((row.componentItem as any).wall_thickness)
                              : null
                        }
                        stockLengthMm={Number(
                          row.stock_length_mm ??
                            (row.componentItem as any)?.stock_length ??
                            0
                        )}
                        materialGrade={String(
                          row.material_grade ||
                            row.rawOverrides?.material_grade_spec ||
                            (row.componentItem as any)?.material_grade ||
                            ""
                        )}
                        lengthPerPieceMm={
                          isSheetRow
                            ? Number(row.part_length ?? 0)
                            : Number(row.cut_length || 0)
                        }
                        facingMm={Number(row.facing_allowance ?? DEFAULT_BAR_FACING_MM)}
                        kerfMm={Number(row.kerf_allowance ?? DEFAULT_BAR_KERF_MM)}
                        cleanupMm={Number(
                          row.cleanup_allowance ?? DEFAULT_BILLET_CLEANUP_MM
                        )}
                        densityGcm3={
                          row.density_g_cm3 != null && Number(row.density_g_cm3) > 0
                            ? Number(row.density_g_cm3)
                            : lookupDensityByGrade(
                                row.material_grade ||
                                  (row.componentItem as any)?.material_grade
                              )
                        }
                        pricePerKg={
                          row.price_per_kg != null && Number(row.price_per_kg) > 0
                            ? Number(row.price_per_kg)
                            : null
                        }
                        priceBasis={
                          row.price_basis === "per_billet"
                            ? "per_billet"
                            : row.price_basis === "per_sheet"
                              ? "per_sheet"
                              : "per_kg"
                        }
                        minReusableMm={
                          row.min_reusable_mm != null
                            ? Number(row.min_reusable_mm)
                            : DEFAULT_MIN_REUSABLE_MM
                        }
                        partsPerBillet={
                          row.parts_per_billet != null
                            ? Number(row.parts_per_billet)
                            : null
                        }
                        billetX={Number(
                          row.billet_x_mm ?? (row.componentItem as any)?.length ?? 0
                        )}
                        billetY={Number(
                          row.billet_y_mm ?? (row.componentItem as any)?.width ?? 0
                        )}
                        billetZ={Number(
                          row.billet_z_mm ?? (row.componentItem as any)?.height ?? 0
                        )}
                        blockMode={(row.block_mode || "discrete") as "discrete" | "cut"}
                        catalogPrice={formulaRowCatalogPrice(row)}
                        catalogUom={
                          row.catalogUnitOfMeasure ||
                          row.componentItem?.unit_of_measure ||
                          null
                        }
                        saving={formulaSaving}
                        onCancel={() => setFormulaRowId(null)}
                        onSave={(payload) => handleSaveFormula(row, payload)}
                      />
                      </div>
                    )}
                    {shouldShowPerLineBomSuggestion({
                      isExplodedView,
                      isFormulaFormRow,
                    }) &&
                      suggestionRowId === row.id &&
                      suggestionExpanded && (
                      <div className={`${bomTableMinWidth} px-3 sm:px-4 pb-2 bg-white border-b border-[#F0F0F0]`}>
                      <MaterialSuggestionPanel
                        open
                        onClose={() => setSuggestionRowId(null)}
                        materialForm={String(
                          (row.componentItem as any)?.material_form || "Round Bar"
                        )}
                        odMm={Number(
                          row.bar_outer_diameter ?? row.componentItem?.outer_diameter ?? 0
                        )}
                        lengthPerPieceMm={Number(row.cut_length || 0)}
                        kerfMm={Number(row.kerf_allowance ?? DEFAULT_BAR_KERF_MM)}
                        facingMm={Number(row.facing_allowance ?? DEFAULT_BAR_FACING_MM)}
                        stockLengthMm={Number(
                          row.stock_length_mm ?? (row.componentItem as any)?.stock_length ?? 0
                        )}
                        materialGrade={String(
                          row.material_grade || (row.componentItem as any)?.material_grade || ""
                        )}
                        pricePerKg={Number(
                          row.price_per_kg != null && Number(row.price_per_kg) > 0
                            ? row.price_per_kg
                            : formulaRowCatalogPrice(row) || 0
                        )}
                        piecesQty={clampPieceQty(
                          Math.max(1, Math.round(assemblyBuildQty) || 1) *
                            clampPieceQty(qty)
                        )}
                        alternateLengths={siblingSizes}
                      />
                      </div>
                    )}
                  </Fragment>
                  );
                })
              )}
            </div>
            </div>
            </div>
            {rawMaterialPickerV2 ? (
              <div className="flex flex-col items-center justify-between gap-3 border-t border-[#E2E8F0] bg-white px-4 py-3 md:flex-row">
                <div className="flex items-center gap-3 text-[13px] text-gray-500">
                  <span>
                    Showing {viewRows.length === 0 ? 0 : bomPageStart + 1}-{bomPageStart + bomPageRows.length} of{" "}
                    {viewRows.length} records
                  </span>
                  <select
                    aria-label="Rows per page"
                    value={bomPageSize}
                    onChange={(e) => {
                      setBomPageSize(Number(e.target.value));
                      setBomPage(1);
                    }}
                    className="h-8 rounded-lg border border-gray-200 bg-white px-2 text-[13px]"
                  >
                    {[10, 25, 50].map((n) => (
                      <option key={n} value={n}>
                        {n} / page
                      </option>
                    ))}
                  </select>
                </div>
                <BoxedPager
                  page={bomCurrentPage}
                  total={bomTotalPages}
                  items={Array.from({ length: bomTotalPages }, (_, i) => ({ label: i + 1, targetPage: i + 1 }))}
                  onPage={setBomPage}
                />
              </div>
            ) : null}

            {rawMaterialPickerV2 ? (
              <footer className="px-3.5 sm:px-4 py-3 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-3 flex-wrap">
                  <div
                    className="w-8 h-8 rounded-full bg-[#F4D5D5] flex items-center justify-center shrink-0"
                    aria-hidden
                  >
                    <img src={summaryIcon} alt="" className="w-[18px] h-[18px]" />
                  </div>
                  <span className="text-sm font-semibold text-[#0F172A]">
                    {bomItemCount} {bomItemCount === 1 ? "Item" : "Items"}
                  </span>
                  <span className="text-sm text-[#6B7280]">
                    Estimated total cost{" "}
                    <span className="font-bold text-[#0F172A]">{formatItemCurrency(totalBomCost)}</span>
                  </span>
                </div>
                <p className="text-xs text-[#6B7280] sm:text-right">
                  Quantities and costs can be edited inline.
                </p>
              </footer>
            ) : null}
          </div>
        </div>
      </div>

      {rawMaterialPickerV2 ? (
        <section className="mt-4 rounded-[10px] border border-[#CBD5E1] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05),0_4px_16px_rgba(15,23,42,0.04)] overflow-hidden">
          <BomTabSectionHeader
            title="Internal notes"
            subtitle="General engineering and assembly notes for this bill of materials."
            action={
              <button
                type="button"
                onClick={handleSaveBomNotes}
                disabled={savingBomNotes}
                className="px-4 py-2 text-[13px] font-semibold rounded-[6px] text-white bg-[#A00000] hover:bg-[#8A0000] transition-colors disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {savingBomNotes ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Save
              </button>
            }
          />
          <div className="p-3.5 sm:p-4">
            <textarea
              value={bomNotes}
              onChange={(e) => setBomNotes(e.target.value)}
              placeholder="Add internal notes for this bill of materials."
              rows={6}
              className="w-full p-3.5 text-[14px] leading-[22px] border border-[#CBD5E1] rounded-[6px] text-[#0F172A] bg-white focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none transition-colors resize-none min-h-[140px]"
            />
          </div>
        </section>
      ) : null}

      {!rawMaterialPickerV2 && (
        <div className="mt-6">
          <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded-[10px] px-4 py-3 flex items-center justify-between">
            <span className="text-[16px] font-semibold text-[#0F172A]">Total BOM Cost</span>
            <span className="text-[16px] font-semibold text-[#0F172A]">{formatItemCurrency(totalBomCost)}</span>
          </div>
        </div>
      )}

      <RoundBarAllowanceModal
        open={allowanceModalOpen}
        onClose={() => {
          setAllowanceModalOpen(false);
          setActiveAllowanceRow(null);
        }}
        materialForm={
          isAllowanceModalForNew
            ? (selectedComponent as any)?.material_form || "Round Bar"
            : String(
                (activeAllowanceRow?.componentItem as any)?.material_form ||
                  activeAllowanceRow?.material_form ||
                  "Round Bar"
              )
        }
        blockMode={
          isAllowanceModalForNew
            ? newBlockMode
            : editingId === activeAllowanceRow?.id
            ? editForm.block_mode
            : ((activeAllowanceRow?.block_mode || "discrete") as "discrete" | "cut")
        }
        cleanup={
          isAllowanceModalForNew
            ? newCleanupAllowance
            : editingId === activeAllowanceRow?.id
            ? editForm.cleanup_allowance
            : Number(activeAllowanceRow?.cleanup_allowance ?? 3)
        }
        kerf={
          isAllowanceModalForNew
            ? newKerf
            : editingId === activeAllowanceRow?.id
            ? editForm.kerf_allowance
            : Number(
                activeAllowanceRow?.kerf_allowance ??
                  (activeAllowanceRow?.part_length != null ||
                  (activeAllowanceRow?.componentItem as any)?.material_form === "Sheet"
                    ? 1.5
                    : 3)
              )
        }
        facing={
          isAllowanceModalForNew
            ? newFacing
            : editingId === activeAllowanceRow?.id
            ? editForm.facing_allowance
            : Number(activeAllowanceRow?.facing_allowance ?? 2)
        }
        spacing={
          isAllowanceModalForNew
            ? newSpacing
            : editingId === activeAllowanceRow?.id
            ? editForm.part_spacing
            : Number(activeAllowanceRow?.part_spacing ?? 5)
        }
        margin={
          isAllowanceModalForNew
            ? newBorderMargin
            : editingId === activeAllowanceRow?.id
            ? editForm.border_margin
            : Number(activeAllowanceRow?.border_margin ?? 10)
        }
        minReusable={
          isAllowanceModalForNew
            ? DEFAULT_MIN_REUSABLE_MM
            : Number(activeAllowanceRow?.min_reusable_mm ?? DEFAULT_MIN_REUSABLE_MM)
        }
        onSave={handleSaveAllowance}
        readOnly={isExplodedView}
      />
    </div>
  );
};
