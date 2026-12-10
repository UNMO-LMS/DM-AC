import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { GripVertical, Loader2, Plus, Trash2, X } from "lucide-react";
import toast from "react-hot-toast";
import type { QuotationLineItem } from "../../types/quotation.types";
import { bomService } from "../../api/bomService";
import { routingService } from "../../api/routingService";
import { quotationService } from "../../api/quotationService";
import { itemService } from "../../api/itemService";
import { machineWorkCategoryService } from "../../api/machineWorkCategoryService";
import { api } from "../../lib/api";
import {
  formatMoney,
  getCurrencySymbol,
} from "../../lib/quotationMath";
import {
  bomComponentCategoryLabel,
  bomComponentDisplayLines,
} from "../../lib/bomComponentDisplay";
import { itemDetailHref } from "../../lib/itemDetailUtils";
import type { CatalogItem } from "../../types/item.types";
import {
  QuotationBomRoutingSideRail,
  type BomRoutingSidePanel,
  type RoutingSideTab,
} from "./QuotationBomRoutingSideRail";
import {
  readRoutingDragData,
  ROUTING_DND_MIME,
  type RoutingDragPayload,
} from "../routing/RoutingResourceSidebar";
import { buildReorderOperations } from "../../lib/routingReorder";
import routingIcon from "../../assets/BOM_ROUTING/Routing.svg";
import routingIconActive from "../../assets/BOM_ROUTING/Operationactive'.svg";
import templateIcon from "../../assets/BOM_ROUTING/template.svg";
import templateIconActive from "../../assets/BOM_ROUTING/template active.svg";
import bomEmptyIcon from "../../assets/BOM_ROUTING/error.svg";

type Props = {
  line: QuotationLineItem;
  currencyCode?: string;
  readOnly?: boolean;
  useMaterialFormulaPricing?: boolean;
  onClose: () => void;
  onApplied?: (patch: Partial<QuotationLineItem>) => void;
};

function formatDurationMinutes(totalMinutes: number): string {
  const m = Math.max(0, Math.round(totalMinutes));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r > 0 ? `${h}h ${r}m` : `${h}h`;
}

function opName(op: Record<string, unknown>) {
  return String(op.operationName || op.name || "Operation");
}

function setupMin(op: Record<string, unknown>) {
  return Number(op.setupTimeMinutes ?? op.setupTime ?? 0) || 0;
}

function runtimeMin(op: Record<string, unknown>) {
  return Number(op.runtimePerUnitMinutes ?? op.runTime ?? 0) || 0;
}

function opSequence(op: Record<string, unknown>, fallback: number) {
  const seq = Number(op.operationSequence ?? op.sequence ?? 0);
  return seq > 0 ? seq : fallback;
}

function opHasSetupAndRuntime(op: Record<string, unknown>) {
  return setupMin(op) > 0 && runtimeMin(op) > 0;
}

function bomCategoryTagClass(label: string): string {
  const key = label.toLowerCase();
  if (key.includes("consumable") || key.includes("hardware")) {
    return "q-bom-routing-overlay__bom-category-tag--consumable";
  }
  if (key.includes("tooling")) {
    return "q-bom-routing-overlay__bom-category-tag--tooling";
  }
  if (key.includes("assembly")) {
    return "q-bom-routing-overlay__bom-category-tag--assembly";
  }
  return "q-bom-routing-overlay__bom-category-tag--raw";
}

export const QuotationBomRoutingOverlay: React.FC<Props> = ({
  line,
  currencyCode = "GBP",
  readOnly = false,
  useMaterialFormulaPricing = false,
  onClose,
  onApplied,
}) => {
  const itemId = Number(line.itemId);
  const sym = getCurrencySymbol(currencyCode);
  const qty = Math.max(1, Number(line.quantity) || 1);

  const [loading, setLoading] = useState(true);
  const [catalogItem, setCatalogItem] = useState<CatalogItem | null>(null);
  const [bomRows, setBomRows] = useState<any[]>([]);
  const [operations, setOperations] = useState<Record<string, unknown>[]>([]);
  const [materialTotal, setMaterialTotal] = useState(0);
  const [routingCost, setRoutingCost] = useState(0);
  const [unitCost, setUnitCost] = useState(0);

  const [sidePanel, setSidePanel] = useState<BomRoutingSidePanel>(null);
  const [activeBomRowId, setActiveBomRowId] = useState<number | string | null>(null);
  const [hoveredBomRowId, setHoveredBomRowId] = useState<number | string | null>(null);
  const [bomDragIndex, setBomDragIndex] = useState<number | null>(null);
  const [machines, setMachines] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [workCategories, setWorkCategories] = useState<{ id: number; name: string; displayName?: string }[]>([]);
  const [savingOpId, setSavingOpId] = useState<number | string | null>(null);
  const [bomPickerRevision, setBomPickerRevision] = useState(0);
  const [bomDuplicateError, setBomDuplicateError] = useState<string | null>(null);
  const [routingNotes, setRoutingNotes] = useState("");
  const [addingCatalogResource, setAddingCatalogResource] = useState(false);
  const [routingDropActive, setRoutingDropActive] = useState(false);

  const onAppliedRef = useRef(onApplied);
  onAppliedRef.current = onApplied;

  const linePriceFallback = Number(line.price ?? 0);
  const freeIssue = Boolean(line.free_issue);
  const freeIssueComponentsRaw = line.free_issue_components ?? "";

  const refreshCost = useCallback(
    async (syncLine = false) => {
      if (!itemId) return;
      let freeIssueComponents: number[] | undefined;
      if (freeIssueComponentsRaw) {
        try {
          const parsed = JSON.parse(freeIssueComponentsRaw);
          if (Array.isArray(parsed)) {
            freeIssueComponents = parsed.map((v) => Number(v)).filter((n) => Number.isFinite(n));
          }
        } catch {
          freeIssueComponents = undefined;
        }
      }
      try {
        const cost = await quotationService.getItemCost(itemId, qty, {
          useMaterialFormulaPricing,
          freeIssue: freeIssue && (!freeIssueComponents || freeIssueComponents.length === 0),
          freeIssueComponents:
            freeIssue && freeIssueComponents && freeIssueComponents.length > 0
              ? freeIssueComponents
              : undefined,
        });
        setMaterialTotal(Number(cost.bomCost ?? 0) || 0);
        setRoutingCost(Number(cost.routingCost ?? 0) || 0);
        const perUnit =
          Number(cost.price ?? 0) ||
          (qty > 0 ? Number(cost.totalCost ?? 0) / qty : 0) ||
          linePriceFallback;
        setUnitCost(perUnit);
        if (syncLine) {
          // Push full live BOM/routing breakdown into the quotation line immediately
          // (no page refresh required).
          onAppliedRef.current?.({
            hasBom: Boolean(cost.hasBom),
            hasRouting: Boolean(cost.hasRouting),
            bomComponents: cost.bomComponents,
            routingOperations: cost.routingOperations,
            setupCost: Number(cost.setupCost) || 0,
            firstOffCost: Number(cost.firstOffCost) || 0,
            unitRuntimeCost: Number(cost.unitRuntimeCost) || 0,
            unitBomCost: Number(cost.unitBomCost) || 0,
            price: perUnit || linePriceFallback,
            total: Number(cost.totalCost) > 0 ? Number(cost.totalCost) : (perUnit || linePriceFallback) * qty,
          });
        }
      } catch {
        /* keep last values */
      }
    },
    [itemId, qty, useMaterialFormulaPricing, freeIssue, freeIssueComponentsRaw, linePriceFallback]
  );

  const loadAll = useCallback(
    async (opts?: { showSpinner?: boolean; syncLine?: boolean }) => {
      if (!itemId) return;
      const showSpinner = opts?.showSpinner ?? false;
      if (showSpinner) setLoading(true);
      try {
        const [item, bom, routingPack, machineRes, vendorRes, categoryPack] = await Promise.all([
          itemService.getById(itemId),
          bomService.getBom(itemId),
          routingService.getItemRouting(itemId),
          api.get("/api/machines/all").catch(() => ({ data: { machines: [] } })),
          api.get("/api/vendors").catch(() => ({ data: { vendors: [] } })),
          machineWorkCategoryService.list().catch(() => ({ categories: [] as { id: number; name: string; machineCount: number }[] })),
        ]);
        setCatalogItem(item);
        setRoutingNotes(String((item as { routing_notes?: string | null })?.routing_notes ?? ""));
        setBomRows(Array.isArray(bom) ? bom : []);
        const ops = routingPack.routing;
        setOperations(Array.isArray(ops) ? ops : []);
        const fromRouting = Array.isArray(routingPack.workCategories) ? routingPack.workCategories : [];
        const categoryById = new Map<number, { id: number; name: string; displayName?: string }>();
        for (const c of fromRouting) {
          if (c?.id != null) {
            const displayName =
              "displayName" in c && c.displayName ? String(c.displayName) : undefined;
            categoryById.set(Number(c.id), {
              id: Number(c.id),
              name: String(c.name || ""),
              displayName,
            });
          }
        }
        for (const c of categoryPack.categories ?? []) {
          if (c?.id == null || categoryById.has(c.id)) continue;
          const machineCount = Number(c.machineCount ?? 0);
          categoryById.set(c.id, {
            id: c.id,
            name: c.name,
            displayName: machineCount === 0 ? `${c.name} (no machines)` : c.name,
          });
        }
        setWorkCategories([...categoryById.values()]);
        setMachines(machineRes.data?.machines ?? machineRes.data ?? []);
        setVendors(vendorRes.data?.vendors ?? vendorRes.data ?? []);
        await refreshCost(Boolean(opts?.syncLine));
      } catch (err) {
        console.error(err);
        toast.error("Could not load BOM and routing");
      } finally {
        if (showSpinner) setLoading(false);
      }
    },
    [itemId, refreshCost]
  );

  useEffect(() => {
    void loadAll({ showSpinner: true, syncLine: false });
    // Only remount data when the catalog item changes — not when quotation line object updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId]);

  const openBomPanel = () => {
    setSidePanel({ view: "drawer", drawerTab: "items" });
  };

  const openRoutingPanel = (
    opId: number | string | null,
    routingTab: RoutingSideTab,
    drawerTab: "items" | "operations" | "template" | "routingSetting" | "operationDetail" = "routingSetting"
  ) => {
    setSidePanel((prev) => ({
      view: "drawer",
      drawerTab,
      opId: opId ?? null,
      routingTab,
      previousDrawerTab:
        drawerTab === "routingSetting" && prev?.view === "drawer" && prev.drawerTab !== "routingSetting"
          ? prev.drawerTab
          : drawerTab === "routingSetting"
            ? "operations"
            : prev?.view === "drawer"
              ? (prev.previousDrawerTab ?? null)
              : null,
    }));
  };

  const closeSidePanel = () => setSidePanel(null);

  const handleDrawerBack = () => {
    if (sidePanel?.view !== "drawer") {
      closeSidePanel();
      return;
    }
    if (sidePanel.drawerTab === "operationDetail") {
      setSidePanel({
        ...sidePanel,
        drawerTab: "routingSetting",
        previousDrawerTab: "operations",
      });
      return;
    }
    closeSidePanel();
  };

  const sortedOperations = useMemo(() => {
    return [...operations].sort(
      (a, b) =>
        opSequence(a, 0) - opSequence(b, 0) ||
        String(a.id ?? "").localeCompare(String(b.id ?? ""))
    );
  }, [operations]);

  // Drag-to-scroll & navigation for operations track
  const routingTrackRef = useRef<HTMLDivElement | null>(null);
  const isDraggingRoutingRef = useRef(false);
  const startXRoutingRef = useRef(0);
  const startScrollLeftRoutingRef = useRef(0);
  const wasDraggedRoutingRef = useRef(false);
  const [isDraggingRouting, setIsDraggingRouting] = useState(false);
  const [canScrollTrackLeft, setCanScrollTrackLeft] = useState(false);
  const [canScrollTrackRight, setCanScrollTrackRight] = useState(false);

  const updateRoutingTrackScrollState = useCallback(() => {
    const el = routingTrackRef.current;
    if (!el) return;
    const hasOverflow = el.scrollWidth > el.clientWidth + 2;
    setCanScrollTrackLeft(hasOverflow && el.scrollLeft > 4);
    setCanScrollTrackRight(hasOverflow && el.scrollLeft < el.scrollWidth - el.clientWidth - 4);
  }, []);

  useEffect(() => {
    const el = routingTrackRef.current;
    if (!el) return;
    updateRoutingTrackScrollState();
    el.addEventListener("scroll", updateRoutingTrackScrollState, { passive: true });
    window.addEventListener("resize", updateRoutingTrackScrollState);
    return () => {
      el.removeEventListener("scroll", updateRoutingTrackScrollState);
      window.removeEventListener("resize", updateRoutingTrackScrollState);
    };
  }, [sortedOperations, updateRoutingTrackScrollState]);

  useEffect(() => {
    const handleWindowMouseMove = (e: MouseEvent) => {
      if (!isDraggingRoutingRef.current || !routingTrackRef.current) return;
      const dx = e.pageX - startXRoutingRef.current;
      if (Math.abs(dx) > 3) {
        wasDraggedRoutingRef.current = true;
        setIsDraggingRouting(true);
      }
      routingTrackRef.current.scrollLeft = startScrollLeftRoutingRef.current - dx;
    };

    const handleWindowMouseUp = () => {
      if (isDraggingRoutingRef.current) {
        isDraggingRoutingRef.current = false;
        setIsDraggingRouting(false);
        setTimeout(() => {
          wasDraggedRoutingRef.current = false;
        }, 60);
      }
    };

    window.addEventListener("mousemove", handleWindowMouseMove);
    window.addEventListener("mouseup", handleWindowMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleWindowMouseMove);
      window.removeEventListener("mouseup", handleWindowMouseUp);
    };
  }, []);

  const handleRoutingTrackMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !routingTrackRef.current) return;
    isDraggingRoutingRef.current = true;
    wasDraggedRoutingRef.current = false;
    startXRoutingRef.current = e.pageX;
    startScrollLeftRoutingRef.current = routingTrackRef.current.scrollLeft;
  };

  const handleRoutingTrackClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (wasDraggedRoutingRef.current) {
      e.stopPropagation();
      e.preventDefault();
      wasDraggedRoutingRef.current = false;
    }
  };

  const handleRoutingTrackWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!routingTrackRef.current) return;
    if (e.deltaY !== 0 && Math.abs(e.deltaX) < Math.abs(e.deltaY)) {
      routingTrackRef.current.scrollLeft += e.deltaY;
    }
  };

  const scrollRoutingTrack = (delta: number) => {
    if (!routingTrackRef.current) return;
    routingTrackRef.current.scrollBy({ left: delta, behavior: "smooth" });
  };

  const templateDrawerActive =
    sidePanel?.view === "drawer" && sidePanel.drawerTab === "template";

  const operationsSettingsActive =
    sidePanel?.view === "drawer" &&
    (sidePanel.drawerTab === "routingSetting" ||
      (sidePanel.drawerTab === "operations" && (sidePanel.routingTab ?? "resources") === "resources"));

  const routingSummary = useMemo(() => {
    let setup = 0;
    let runtime = 0;
    for (const op of operations) {
      setup += setupMin(op);
      runtime += runtimeMin(op) * qty;
    }
    return {
      count: operations.length,
      setup,
      runtime,
      total: setup + runtime,
    };
  }, [operations, qty]);

  const assemblyTitle =
    catalogItem?.itemName ||
    catalogItem?.itemTitle ||
    line.item_title ||
    line.item?.itemName ||
    catalogItem?.itemId ||
    `Item ${itemId}`;

  const assemblyCode =
    catalogItem?.itemId ||
    line.item?.itemId ||
    (itemId ? `IT#${itemId}` : "");

  const assemblySubtitle =
    catalogItem?.itemSubtitle?.trim() ||
    String((catalogItem as { item_subtitle?: string } | null)?.item_subtitle ?? "").trim() ||
    line.item_subtitle?.trim() ||
    line.item?.itemSubtitle?.trim() ||
    "";

  const defaultInHouseTimes = (payload: RoutingDragPayload) => {
    const setupRaw =
      payload.kind === "machine" || payload.kind === "process" ? Number(payload.setupTimeMinutes ?? 0) : 0;
    const runtimeRaw =
      payload.kind === "machine" || payload.kind === "process"
        ? Number(payload.runtimePerUnitMinutes ?? 0)
        : 0;
    return {
      setup: setupRaw > 0 ? setupRaw : 1,
      runtime: runtimeRaw > 0 ? runtimeRaw : 1,
    };
  };

  const addFromResource = async (payload: RoutingDragPayload) => {
    if (readOnly) {
      toast.error("This quotation is read-only");
      return;
    }
    if (!itemId) {
      toast.error("No catalog item linked to this line");
      return;
    }
    if (addingCatalogResource) return;
    setAddingCatalogResource(true);
    try {
      const nextSeq =
        operations.reduce((max, op) => Math.max(max, Number(op.operationSequence ?? op.sequence ?? 0)), 0) +
        1;
      if (payload.kind === "subcontractor") {
        const opName = String(payload.name || "Subcontract").startsWith("Subcontract")
          ? payload.name
          : `Subcontract - ${payload.name}`;
        await routingService.create({
          itemId,
          operationName: opName,
          sequence: nextSeq,
          setupTime: 0,
          runTime: 0,
          vendorId: payload.vendorId,
          isSubcontracted: true,
          machineType: payload.vendorId ? null : payload.machineType || null,
        });
      } else if (payload.kind === "category") {
        const { setup, runtime } = defaultInHouseTimes(payload);
        await routingService.create({
          itemId,
          operationName: payload.name,
          machineWorkCategoryId: payload.id,
          machineType: null,
          sequence: nextSeq,
          setupTime: setup,
          runTime: runtime,
        });
      } else {
        const { setup, runtime } = defaultInHouseTimes(payload);
        await routingService.create({
          itemId,
          operationName: payload.name,
          machineType: payload.name,
          sequence: nextSeq,
          setupTime: setup,
          runTime: runtime,
        });
      }
      toast.success("Added to routing");
      await loadAll({ syncLine: true });
      setSidePanel((prev) =>
        prev?.view === "drawer"
          ? {
              ...prev,
              drawerTab: "routingSetting",
              routingTab: "resources",
              previousDrawerTab:
                prev.drawerTab === "operations" ? "operations" : prev.previousDrawerTab ?? "operations",
            }
          : prev
      );
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to add operation");
    } finally {
      setAddingCatalogResource(false);
    }
  };

  const patchOperation = async (opId: number | string, patch: Record<string, unknown>) => {
    if (readOnly) return;
    setSavingOpId(opId);
    try {
      await routingService.update(opId, {
        operationName: patch.operationName as string | undefined,
        sequence: patch.operationSequence as number | undefined,
        machineType: patch.machineType as string | null | undefined,
        machineWorkCategoryId: patch.machineWorkCategoryId as number | null | undefined,
        setupTime: patch.setupTimeMinutes as number | undefined,
        runTime: patch.runtimePerUnitMinutes as number | undefined,
        firstOffRequired: patch.firstOffRequired as boolean | undefined,
        notes: patch.notes as string | undefined,
      });
      setOperations((prev) =>
        prev.map((op) => (String(op.id) === String(opId) ? { ...op, ...patch } : op))
      );
      if (patch.operationSequence !== undefined && itemId) {
        const list = [...sortedOperations];
        const from = list.findIndex((op) => String(op.id) === String(opId));
        const to = Math.min(
          Math.max(Number(patch.operationSequence) - 1, 0),
          Math.max(list.length - 1, 0)
        );
        if (from >= 0 && from !== to) {
          const [moved] = list.splice(from, 1);
          list.splice(to, 0, moved);
          await routingService.reorder(itemId, buildReorderOperations(list), moved.id as number);
        }
      }
      await loadAll({ syncLine: true });
      await refreshCost(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not save operation");
    } finally {
      setSavingOpId(null);
    }
  };

  const deleteRoutingOp = async (opId: number | string) => {
    if (readOnly) return;
    const target = sortedOperations.find((op) => String(op.id) === String(opId));
    const label = target
      ? String(target.operationName || target.name || "this operation")
      : "this operation";

    const { showConfirmModal } = await import("../ui/ConfirmModal");
    showConfirmModal({
      title: "Delete operation?",
      message: `Remove “${label}” from this item’s routing? Setup and runtime for this step will be removed from the cost.`,
      confirmText: "Delete",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: () => {
        void (async () => {
          const previous = operations;
          // Optimistic remove so the row disappears even if toast is behind the overlay.
          setOperations((prev) => prev.filter((op) => String(op.id) !== String(opId)));
          setSidePanel((prev) => {
            if (prev?.view !== "drawer") return prev;
            if (prev.opId != null && String(prev.opId) === String(opId)) {
              return { ...prev, opId: null };
            }
            return prev;
          });
          try {
            await routingService.delete(opId);
            toast.success("Operation deleted", { duration: 2500 });
            await loadAll({ syncLine: true });
          } catch (err: any) {
            setOperations(previous);
            const message =
              err?.response?.data?.message || err?.message || "Could not delete operation";
            showConfirmModal({
              title: "Could not delete operation",
              message,
              confirmText: "OK",
              hideCancel: true,
              type: "warning",
              onConfirm: () => {},
            });
          }
        })();
      },
    });
  };

  const reorderRoutingOps = async (fromIndex: number, toIndex: number) => {
    if (readOnly || !itemId) return;
    const list = [...sortedOperations];
    if (fromIndex < 0 || fromIndex >= list.length || toIndex < 0 || toIndex >= list.length) return;
    const [moved] = list.splice(fromIndex, 1);
    list.splice(toIndex, 0, moved);
    try {
      await routingService.reorder(itemId, buildReorderOperations(list), moved.id as number);
      await loadAll({ syncLine: true });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not reorder operations");
    }
  };

  const openRoutingOpDetail = (opId: number | string) => {
    setSidePanel((prev) => {
      if (prev?.view !== "drawer") {
        return {
          view: "drawer",
          drawerTab: "operationDetail",
          opId,
          routingTab: "resources",
          previousDrawerTab: "routingSetting",
        };
      }
      return {
        ...prev,
        drawerTab: "operationDetail",
        opId,
        previousDrawerTab: prev.drawerTab === "routingSetting" ? "routingSetting" : prev.previousDrawerTab ?? "routingSetting",
      };
    });
  };

  const saveRoutingNotes = async () => {
    if (readOnly || !itemId) return;
    try {
      await itemService.update(itemId, { routing_notes: routingNotes || null } as Partial<CatalogItem>);
      setCatalogItem((prev) =>
        prev ? ({ ...prev, routing_notes: routingNotes || null } as CatalogItem) : prev
      );
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not save routing notes");
    }
  };

  const addBomComponent = async (component: CatalogItem) => {
    if (readOnly) return;
    const componentId = Number(component.id);
    const alreadyInBom = bomRows.some((row) => {
      const rowComponentId = Number(
        row.componentItemId ??
          row.component_item_id ??
          row.componentItem?.id ??
          row.component_item?.id
      );
      return Number.isFinite(rowComponentId) && rowComponentId === componentId;
    });
    const duplicateMsg =
      "This variation already exists in the BOM. Duplicate entries are not allowed.";
    if (alreadyInBom) {
      setBomDuplicateError(duplicateMsg);
      toast.error(duplicateMsg, { id: "bom-duplicate-variation", duration: 5000 });
      return;
    }
    try {
      setBomDuplicateError(null);
      await bomService.createBom({
        parentItemId: itemId,
        componentItemId: component.id,
        quantity: 1,
        unit_of_measure: "Pieces",
      });
      toast.success("BOM component added");
      const bom = await bomService.getBom(itemId);
      setBomRows(Array.isArray(bom) ? bom : []);
      await refreshCost(true);
      setBomPickerRevision((n) => n + 1);
    } catch (err: any) {
      const msg = String(err?.response?.data?.message || "");
      if (/already exists|duplicate/i.test(msg)) {
        setBomDuplicateError(duplicateMsg);
        toast.error(duplicateMsg, { id: "bom-duplicate-variation", duration: 5000 });
        return;
      }
      toast.error(msg || "Failed to add BOM item");
    }
  };

  const removeBomRow = async (rowId: number | string) => {
    if (readOnly) return;
    try {
      await bomService.deleteBom(rowId);
      toast.success("BOM line removed");
      setActiveBomRowId(null);
      const bom = await bomService.getBom(itemId);
      setBomRows(Array.isArray(bom) ? bom : []);
      await refreshCost(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not remove BOM item");
    }
  };

  const reorderBomRows = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    const next = [...bomRows];
    if (fromIndex >= next.length || toIndex >= next.length) return;
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    setBomRows(next);
    setActiveBomRowId(moved.id);
  };

  const updateBomQty = async (rowId: number | string, raw: string) => {
    const qtyNext = Math.max(0.001, Number(raw) || 1);
    try {
      await bomService.updateBom(rowId, { quantity: qtyNext });
      setBomRows((prev) =>
        prev.map((row) =>
          String(row.id) === String(rowId) ? { ...row, quantity: qtyNext, quantity_per_unit: qtyNext } : row
        )
      );
      setActiveBomRowId(null);
      await refreshCost(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not update quantity");
    }
  };

  const totalLineCost = unitCost * qty;

  const handleClose = () => {
    void refreshCost(true).finally(onClose);
  };

  const clearBomRowSelectionUnlessRow = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest(".q-bom-routing-overlay__bom-row")) return;
    setActiveBomRowId(null);
    setHoveredBomRowId(null);
  };

  const overlay = (
    <div
      className="q-bom-routing-overlay"
      data-plumb-id="bom-routing"
      role="dialog"
      aria-modal="true"
      aria-labelledby="q-bom-routing-title"
    >
      <div className="q-bom-routing-overlay__backdrop" onClick={handleClose} aria-hidden />
      <div
        className={`q-bom-routing-overlay__sheet${sidePanel ? " q-bom-routing-overlay__sheet--drawer-open" : ""}`}
        data-testid="bom-routing-overlay"
      >
        <div className="q-bom-routing-overlay__layout">
          <QuotationBomRoutingSideRail
            panel={sidePanel}
            itemId={itemId}
            assemblyLabel={assemblyTitle}
            bomPickerRevision={bomPickerRevision}
            readOnly={readOnly}
            operations={sortedOperations}
            machines={machines}
            vendors={vendors}
            workCategories={workCategories}
            savingOpId={savingOpId}
            onClose={closeSidePanel}
            onDrawerBack={handleDrawerBack}
            onDrawerTab={(tab) => {
              if (sidePanel?.view !== "drawer") {
                setSidePanel({
                  view: "drawer",
                  drawerTab: tab,
                  routingTab: "resources",
                  opId: tab === "operations" ? null : tab === "routingSetting" ? null : undefined,
                  previousDrawerTab: tab === "routingSetting" ? null : null,
                });
                return;
              }
              const fromTab = sidePanel.drawerTab;
              setSidePanel({
                ...sidePanel,
                drawerTab: tab,
                opId:
                  tab === "operations"
                    ? null
                    : tab === "routingSetting"
                      ? (sidePanel.opId ?? null)
                      : sidePanel.opId,
                previousDrawerTab:
                  tab === "routingSetting" && fromTab !== "routingSetting"
                    ? fromTab
                    : tab === "operations" || tab === "items" || tab === "template"
                      ? sidePanel.previousDrawerTab ?? null
                      : sidePanel.previousDrawerTab,
              });
            }}
            onPickBom={(hit) => void addBomComponent(hit)}
            bomDuplicateError={bomDuplicateError}
            onDismissBomDuplicateError={() => setBomDuplicateError(null)}
            onPickResource={(p) => {
              void addFromResource(p);
            }}
            catalogAddInFlight={addingCatalogResource}
            onSelectOp={(opId) => {
              if (sidePanel?.view !== "drawer") return;
              const same = sidePanel.opId != null && String(sidePanel.opId) === String(opId);
              setSidePanel({
                ...sidePanel,
                drawerTab: "operations",
                opId: same ? null : opId,
                routingTab: sidePanel.routingTab ?? "resources",
              });
            }}
            onPatchOperation={patchOperation}
            onRoutingTemplateApplied={() => {
              void loadAll({ syncLine: true });
            }}
            lineQty={qty}
            routingNotes={routingNotes}
            onRoutingNotesChange={setRoutingNotes}
            onRoutingNotesBlur={() => void saveRoutingNotes()}
            onOpenAddOperations={() => {
              if (sidePanel?.view !== "drawer") {
                setSidePanel({
                  view: "drawer",
                  drawerTab: "operations",
                  routingTab: "resources",
                  opId: null,
                  previousDrawerTab: "routingSetting",
                });
                return;
              }
              setSidePanel({
                ...sidePanel,
                drawerTab: "operations",
                opId: null,
                previousDrawerTab: "routingSetting",
              });
            }}
            onSelectRoutingOp={(opId) => {
              if (sidePanel?.view !== "drawer") return;
              setSidePanel({
                ...sidePanel,
                drawerTab: "routingSetting",
                opId,
                routingTab: "resources",
              });
            }}
            onDeleteRoutingOp={(opId) => void deleteRoutingOp(opId)}
            onReorderRoutingOps={(from, to) => void reorderRoutingOps(from, to)}
            onOpenRoutingOpDetail={openRoutingOpDetail}
            currencyCode={currencyCode}
          />

          <div className="q-bom-routing-overlay__main">
        <div className="q-bom-routing-overlay__workspace" data-plumb-id="main-workspace-container">
        <div
          className="q-bom-routing-overlay__body"
          onMouseDown={clearBomRowSelectionUnlessRow}
        >
          {loading ? (
            <div className="q-bom-routing-overlay__loading">
              <Loader2 className="h-6 w-6 animate-spin text-[#A00000]" aria-hidden />
              <span>Loading BOM and routing…</span>
            </div>
          ) : (
            <>
              <header className="q-bom-routing-overlay__intro flex flex-wrap items-center justify-between gap-2.5 pb-2 mb-3 border-b border-gray-100">
                <div className="min-w-0">
                  <h2 id="q-bom-routing-title" className="q-bom-routing-overlay__title">
                    Bill of Materials and Routing
                  </h2>
                  <p className="q-bom-routing-overlay__subtitle">
                    Job-specific active routing master and component allocation
                  </p>
                </div>
                <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 ml-auto">
                  {Number.isFinite(itemId) && itemId > 0 ? (
                    <a
                      href={itemDetailHref(itemId, { tab: "bom" })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center px-3 sm:px-3.5 py-1.5 text-xs font-semibold !text-white bg-[#8B0000] hover:bg-[#730000] rounded-lg transition-colors shadow-2xs cursor-pointer"
                    >
                      Open full item
                    </a>
                  ) : null}
                  <button
                    type="button"
                    onClick={handleClose}
                    className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </header>

              <section
                className="q-bom-routing-overlay__assembly"
                data-plumb-id="section-card-summarizing-the-parent-asse"
                data-testid="bom-routing-assembly-header"
              >
                <div className="q-bom-routing-overlay__assembly-id">
                  <div className="q-bom-routing-overlay__assembly-thumb" aria-hidden>
                    {assemblyCode}
                  </div>
                  <div>
                    <h3 className="q-bom-routing-overlay__assembly-name">{assemblyTitle}</h3>
                    {assemblySubtitle ? (
                      <p className="q-bom-routing-overlay__assembly-kind">{assemblySubtitle}</p>
                    ) : null}
                  </div>
                </div>
                <div className="q-bom-routing-overlay__assembly-stats">
                  <StatTile
                    label="Quantity"
                    value={qty === 1 ? "1 Piece" : `${qty} Pieces`}
                  />
                  <StatTile label="Unit Cost" value={formatMoney(unitCost, currencyCode)} />
                  <StatTile label="Total Cost" value={formatMoney(totalLineCost, currencyCode)} emphasize />
                </div>
              </section>

              <div
                className="q-bom-routing-overlay__routing-indicator"
                data-plumb-id="routing-operation-indicator-pill-line"
              >
                <span className="q-bom-routing-overlay__routing-branch" aria-hidden>
                  ↳
                </span>
                <div
                  className={`q-bom-routing-overlay__routing-indicator-track${
                    routingDropActive ? " is-drop-target" : ""
                  }`}
                  data-plumb-id="background-border-5"
                  onDragEnter={(e) => {
                    if (readOnly || !e.dataTransfer.types.includes(ROUTING_DND_MIME)) return;
                    e.preventDefault();
                    setRoutingDropActive(true);
                  }}
                  onDragOver={(e) => {
                    if (readOnly || !e.dataTransfer.types.includes(ROUTING_DND_MIME)) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "copy";
                    setRoutingDropActive(true);
                  }}
                  onDragLeave={(e) => {
                    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                    setRoutingDropActive(false);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setRoutingDropActive(false);
                    if (readOnly) return;
                    const payload = readRoutingDragData(e);
                    if (payload) void addFromResource(payload);
                  }}
                >
                  {canScrollTrackLeft ? (
                    <button
                      type="button"
                      className="q-bom-routing-overlay__routing-nav-btn q-bom-routing-overlay__routing-nav-btn--left"
                      onClick={() => scrollRoutingTrack(-160)}
                      title="Scroll left"
                      aria-label="Scroll left"
                    >
                      ‹
                    </button>
                  ) : null}
                  <div
                    ref={routingTrackRef}
                    onMouseDown={handleRoutingTrackMouseDown}
                    onClickCapture={handleRoutingTrackClickCapture}
                    onWheel={handleRoutingTrackWheel}
                    className={`q-bom-routing-overlay__routing-indicator-inline${
                      isDraggingRouting ? " is-dragging" : ""
                    }`}
                  >
                    {sortedOperations.length === 0 ? (
                      <button
                        type="button"
                        className="q-bom-routing-overlay__routing-op-chip q-bom-routing-overlay__routing-op-chip--empty"
                        onClick={() => !readOnly && openRoutingPanel(null, "resources", "operations")}
                        disabled={readOnly}
                      >
                        <span className="q-bom-routing-overlay__routing-op-chip-label">No Operations</span>
                      </button>
                    ) : (
                      sortedOperations.map((op, idx) => {
                        const complete = opHasSetupAndRuntime(op);
                        const seq = opSequence(op, idx + 1);
                        const selected =
                          sidePanel?.view === "drawer" &&
                          (sidePanel.drawerTab === "routingSetting" || sidePanel.drawerTab === "operations") &&
                          String(sidePanel.opId) === String(op.id);
                        return (
                          <button
                            key={String(op.id)}
                            type="button"
                            className={`q-bom-routing-overlay__routing-op-chip${
                              selected ? " is-selected" : ""
                            }`}
                            data-plumb-id="background-border"
                            onClick={() =>
                              openRoutingPanel(op.id as number | string, "resources", "routingSetting")
                            }
                            title={opName(op)}
                          >
                            {complete ? (
                              <span
                                className="q-bom-routing-overlay__routing-op-chip-badge q-bom-routing-overlay__routing-op-chip-badge--seq"
                                aria-hidden
                              >
                                {seq}
                              </span>
                            ) : (
                              <span
                                className="q-bom-routing-overlay__routing-op-chip-badge q-bom-routing-overlay__routing-op-chip-badge--warn"
                                aria-hidden
                              >
                                !
                              </span>
                            )}
                            <span className="q-bom-routing-overlay__routing-op-chip-label">
                              {opName(op)}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                  {canScrollTrackRight ? (
                    <button
                      type="button"
                      className="q-bom-routing-overlay__routing-nav-btn q-bom-routing-overlay__routing-nav-btn--right"
                      onClick={() => scrollRoutingTrack(160)}
                      title="Scroll right"
                      aria-label="Scroll right"
                    >
                      ›
                    </button>
                  ) : null}
                  {!readOnly ? (
                    <div className="q-bom-routing-overlay__op-tools">
                      <button
                        type="button"
                        className={`q-bom-routing-overlay__icon-btn${
                          operationsSettingsActive ? " q-bom-routing-overlay__icon-btn--asset" : ""
                        }`}
                        title="Operations"
                        onClick={() => openRoutingPanel(null, "resources", "operations")}
                      >
                        <img
                          src={operationsSettingsActive ? routingIconActive : routingIcon}
                          alt=""
                          width={24}
                          height={24}
                        />
                      </button>
                      <button
                        type="button"
                        className={`q-bom-routing-overlay__icon-btn${
                          templateDrawerActive ? " q-bom-routing-overlay__icon-btn--asset" : ""
                        }`}
                        title="Templates"
                        onClick={() => openRoutingPanel(null, "template", "template")}
                      >
                        <img
                          src={templateDrawerActive ? templateIconActive : templateIcon}
                          alt=""
                          width={24}
                          height={24}
                        />
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>

              {!readOnly ? (
                <div className="q-bom-routing-overlay__bom-add-row">
                  <button
                    type="button"
                    className="q-bom-routing-overlay__add-bom"
                    data-testid="bom-routing-add-bom"
                    onClick={openBomPanel}
                  >
                    <Plus className="h-2.5 w-2.5" strokeWidth={2.5} aria-hidden />
                    Add BOM Item
                  </button>
                </div>
              ) : null}

              <section className="q-bom-routing-overlay__bom-block">

                {bomRows.length === 0 ? (
                  <div className="q-bom-routing-overlay__bom-empty">
                    <img src={bomEmptyIcon} alt="" className="q-bom-routing-overlay__bom-empty-icon" width={52} height={52} />
                    <h4>No Bill of Materials (BOM) Allocated</h4>
                    <p className="q-bom-routing-overlay__bom-empty-hint">
                      <img src={templateIcon} alt="" width={14} height={14} className="inline-block mr-1.5 opacity-80" />
                      Use <strong>Add BOM Item</strong> to allocate raw materials, tooling, or sub-assemblies for this
                      catalog item.
                    </p>
                  </div>
                ) : (
                  <div
                    className="q-bom-routing-overlay__bom-table"
                    data-plumb-id="section-list-of-components-sub-assemblie"
                  >
                    <div className="q-bom-routing-overlay__bom-head" data-plumb-id="header-row">
                      <span>List BOM</span>
                      <span>Quantity</span>
                      <span>UOM</span>
                      <span>Unit Cost</span>
                      <span>Total</span>
                      <span className="q-bom-routing-overlay__bom-head-spacer" aria-hidden />
                    </div>
                    <ul className="q-bom-routing-overlay__bom-list">
                      {bomRows.map((row, idx) => {
                        const comp = row.componentItem as CatalogItem | undefined;
                        const { title, subtitle } = bomComponentDisplayLines(comp, "Component");
                        const categoryLabel = bomComponentCategoryLabel(comp);
                        const per =
                          Number(
                            row.unit_cost ??
                              row.unitCost ??
                              comp?.perUnitPrice ??
                              (comp as { unitPrice?: number })?.unitPrice ??
                              0
                          ) || 0;
                        const rowQty = Number(row.quantity ?? row.quantity_per_unit ?? 1) || 1;
                        const rowId = row.id;
                        const isActive = String(activeBomRowId) === String(rowId);
                        const isHovered = String(hoveredBomRowId) === String(rowId);
                        const rowEngaged = isActive || isHovered;
                        const uom = String(row.unit_of_measure || row.unitOfMeasure || "Pieces");
                        const rowExt = per * rowQty;
                        return (
                          <li
                            key={String(rowId)}
                            className={`q-bom-routing-overlay__bom-row${
                              rowEngaged ? " q-bom-routing-overlay__bom-row--active" : ""
                            }${bomDragIndex === idx ? " q-bom-routing-overlay__bom-row--dragging" : ""}`}
                            data-plumb-id="article-item-1-80001-sub-assembly-1"
                            data-testid="bom-routing-row"
                            onClick={() => setActiveBomRowId(rowId)}
                            onMouseEnter={() => setHoveredBomRowId(rowId)}
                            onMouseLeave={() =>
                              setHoveredBomRowId((prev) => (String(prev) === String(rowId) ? null : prev))
                            }
                            onDragOver={(e) => {
                              if (readOnly) return;
                              e.preventDefault();
                              e.dataTransfer.dropEffect = "move";
                            }}
                            onDrop={(e) => {
                              if (readOnly) return;
                              e.preventDefault();
                              const fromRaw = e.dataTransfer.getData("text/plain");
                              const from = fromRaw ? Number(fromRaw) : bomDragIndex;
                              if (from == null || Number.isNaN(from)) return;
                              reorderBomRows(from, idx);
                              setBomDragIndex(null);
                            }}
                          >
                            <div
                              className="q-bom-routing-overlay__bom-row-desktop"
                              aria-hidden="false"
                            >
                            <div className="q-bom-routing-overlay__bom-row-leading">
                              {!readOnly ? (
                                <div
                                  className="q-bom-routing-overlay__bom-drag"
                                  title="Drag to reorder"
                                  draggable
                                  onDragStart={(e) => {
                                    e.stopPropagation();
                                    setBomDragIndex(idx);
                                    e.dataTransfer.effectAllowed = "move";
                                    e.dataTransfer.setData("text/plain", String(idx));
                                  }}
                                  onDragEnd={() => setBomDragIndex(null)}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <GripVertical className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
                                </div>
                              ) : null}
                              <span className="q-bom-routing-overlay__bom-row-accent" aria-hidden />
                              <div className="q-bom-routing-overlay__bom-row-identity">
                                <div className="q-bom-routing-overlay__bom-row-title-line">
                                  <span className="q-bom-routing-overlay__bom-comp-title">{title}</span>
                                  {categoryLabel && categoryLabel !== "—" ? (
                                    <span
                                      className={`q-bom-routing-overlay__bom-category-tag ${bomCategoryTagClass(categoryLabel)}`}
                                    >
                                      {categoryLabel}
                                    </span>
                                  ) : null}
                                </div>
                                {subtitle ? (
                                  <div className="q-bom-routing-overlay__bom-comp-sub">{subtitle}</div>
                                ) : null}
                              </div>
                            </div>
                            <div className="q-bom-routing-overlay__bom-row-qty">
                              {readOnly ? (
                                <span>{rowQty}</span>
                              ) : rowEngaged ? (
                                <input
                                  type="number"
                                  min={0.001}
                                  step={0.001}
                                  className="q-bom-routing-overlay__bom-qty-input"
                                  defaultValue={rowQty}
                                  key={`qty-${rowId}-${rowQty}`}
                                  onClick={(e) => e.stopPropagation()}
                                  onFocus={() => setActiveBomRowId(rowId)}
                                  onBlur={(e) => {
                                    void updateBomQty(rowId, e.target.value);
                                  }}
                                />
                              ) : (
                                <span className="q-bom-routing-overlay__bom-qty-text">{rowQty}</span>
                              )}
                            </div>
                            <div className="q-bom-routing-overlay__bom-row-uom">{uom}</div>
                            <div className="q-bom-routing-overlay__bom-row-money">
                              {sym}
                              {per.toFixed(2)}
                            </div>
                            <div className="q-bom-routing-overlay__bom-row-ext">
                              {sym}
                              {rowExt.toFixed(2)}
                            </div>
                            <div className="q-bom-routing-overlay__bom-row-actions">
                              {!readOnly && rowEngaged ? (
                                <button
                                  type="button"
                                  className="q-bom-routing-overlay__bom-delete"
                                  title="Remove BOM line"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void removeBomRow(rowId);
                                  }}
                                >
                                  <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                                </button>
                              ) : null}
                            </div>
                            </div>
                            <div
                              className="q-bom-routing-overlay__bom-row-mobile"
                              data-testid="bom-routing-mobile-card"
                            >
                              <div className="q-bom-routing-overlay__bom-card-top">
                                {!readOnly ? (
                                  <button
                                    type="button"
                                    className="q-bom-routing-overlay__bom-card-drag"
                                    title="Drag to reorder"
                                    draggable
                                    onDragStart={(e) => {
                                      e.stopPropagation();
                                      setBomDragIndex(idx);
                                      e.dataTransfer.effectAllowed = "move";
                                      e.dataTransfer.setData("text/plain", String(idx));
                                    }}
                                    onDragEnd={() => setBomDragIndex(null)}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <GripVertical className="h-4 w-4" strokeWidth={2} aria-hidden />
                                  </button>
                                ) : null}
                                <div className="q-bom-routing-overlay__bom-card-identity">
                                  <div className="q-bom-routing-overlay__bom-card-title-line">
                                    <span className="q-bom-routing-overlay__bom-comp-title">{title}</span>
                                    {categoryLabel && categoryLabel !== "—" ? (
                                      <span
                                        className={`q-bom-routing-overlay__bom-category-tag ${bomCategoryTagClass(categoryLabel)}`}
                                      >
                                        {categoryLabel}
                                      </span>
                                    ) : null}
                                  </div>
                                  {subtitle ? (
                                    <div className="q-bom-routing-overlay__bom-comp-sub">{subtitle}</div>
                                  ) : null}
                                </div>
                                {!readOnly ? (
                                  <button
                                    type="button"
                                    className="q-bom-routing-overlay__bom-card-delete"
                                    title="Remove BOM line"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void removeBomRow(rowId);
                                    }}
                                  >
                                    <Trash2 className="h-5 w-5" strokeWidth={1.75} />
                                  </button>
                                ) : null}
                              </div>
                              <dl className="q-bom-routing-overlay__bom-card-meta">
                                <div>
                                  <dt>Qty</dt>
                                  <dd>{rowQty}</dd>
                                </div>
                                <div>
                                  <dt>UOM</dt>
                                  <dd>{uom}</dd>
                                </div>
                                <div>
                                  <dt>Unit</dt>
                                  <dd>{formatMoney(per, currencyCode)}</dd>
                                </div>
                                <div>
                                  <dt>Total</dt>
                                  <dd>{formatMoney(rowExt, currencyCode)}</dd>
                                </div>
                              </dl>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
        {!loading ? (
          <footer className="q-bom-routing-overlay__footer" data-plumb-id="bottom-summary-cost-rollup-bar-margin">
            <div className="q-bom-routing-overlay__bom-footer-bar">
              <p className="q-bom-routing-overlay__bom-lines-summary">
                <span className="q-bom-routing-overlay__bom-lines-label">BOM Lines:</span>
                <span className="q-bom-routing-overlay__bom-lines-count">{bomRows.length} Allocated</span>
              </p>
              <p className="q-bom-routing-overlay__bom-material-total">
                <span className="q-bom-routing-overlay__bom-material-label">Total Material Cost</span>
                <span className="q-bom-routing-overlay__bom-material-value">
                  {formatMoney(materialTotal, currencyCode)}
                </span>
              </p>
            </div>
            <div className="q-bom-routing-overlay__rollup">
              <RollupTile label="Total Operation" value={String(routingSummary.count)} />
              <RollupTile label="Total Setup Time" value={formatDurationMinutes(routingSummary.setup)} />
              <RollupTile label="Total Runtime" value={formatDurationMinutes(routingSummary.runtime)} />
              <RollupTile label="Total Time" value={formatDurationMinutes(routingSummary.total)} />
              <RollupTile
                label="Total Cost"
                value={formatMoney(routingCost + materialTotal, currencyCode)}
                emphasize
              />
            </div>
          </footer>
        ) : null}
        </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(overlay, document.body);
};

function StatTile({ label, value, emphasize }: { label: string; value: string; emphasize?: boolean }) {
  return (
    <div className={`q-bom-routing-overlay__stat${emphasize ? " q-bom-routing-overlay__stat--total" : ""}`}>
      <span className="q-bom-routing-overlay__stat-label">{label}</span>
      <span className="q-bom-routing-overlay__stat-value">{value}</span>
    </div>
  );
}

function RollupTile({ label, value, emphasize }: { label: string; value: string; emphasize?: boolean }) {
  return (
    <div className={`q-bom-routing-overlay__rollup-tile${emphasize ? " q-bom-routing-overlay__rollup-tile--emph" : ""}`}>
      <span className="q-bom-routing-overlay__rollup-label">{label}</span>
      <span className="q-bom-routing-overlay__rollup-value">{value}</span>
    </div>
  );
}