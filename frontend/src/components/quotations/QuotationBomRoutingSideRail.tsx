import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GripVertical, Search, X } from "lucide-react";
import type { CatalogItem } from "../../types/item.types";
import bomComponentSelectionIcon from "../../assets/BOM_ROUTING/Bomcomponentselection.svg";
import drawerOpChevronIcon from "../../assets/BOM_ROUTING/chevron.svg";
import { BomRawMaterialSizePicker } from "../../features/bom/components/BomRawMaterialSizePicker";
import { RoutingTemplatePanel } from "../routing/RoutingTemplatePanel";
import { QuotationRoutingSettingPanel } from "./QuotationRoutingSettingPanel";
import { QuotationRoutingOperationDetailPanel } from "./QuotationRoutingOperationDetailPanel";
import { setRoutingDragData, type RoutingDragPayload } from "../routing/RoutingResourceSidebar";

export type RoutingSideTab = "resources" | "template";

export type BomRoutingSidePanel =
  | null
  | {
      view: "drawer";
      /** Figma: Items = add BOM, Operations = routing drawer */
      drawerTab: "items" | "operations" | "template" | "routingSetting" | "operationDetail";
      opId?: number | string | null;
      routingTab?: RoutingSideTab;
      /** Drawer X returns here when set (e.g. operations catalog ← routing setting). */
      previousDrawerTab?:
        | "items"
        | "operations"
        | "template"
        | "routingSetting"
        | "operationDetail"
        | null;
    };

type Props = {
  panel: BomRoutingSidePanel;
  itemId: number;
  assemblyLabel: string;
  readOnly?: boolean;
  bomPickerRevision?: number;
  operations: Record<string, unknown>[];
  machines: unknown[];
  vendors: unknown[];
  workCategories?: { id: number; name: string; displayName?: string }[];
  savingOpId: number | string | null;
  onClose: () => void;
  onDrawerBack?: () => void;
  onDrawerTab: (tab: "items" | "operations" | "template" | "routingSetting" | "operationDetail") => void;
  lineQty?: number;
  currencyCode?: string;
  routingNotes?: string;
  onRoutingNotesChange?: (value: string) => void;
  onRoutingNotesBlur?: () => void;
  onOpenAddOperations?: () => void;
  onSelectRoutingOp?: (opId: number | string) => void;
  onDeleteRoutingOp?: (opId: number | string) => void | Promise<void>;
  onOpenRoutingOpDetail?: (opId: number | string) => void;
  onReorderRoutingOps?: (fromIndex: number, toIndex: number) => void | Promise<void>;
  onPickBom: (item: CatalogItem) => void | Promise<void>;
  /** Shown under BOM picker when a duplicate variation is blocked. */
  bomDuplicateError?: string | null;
  onDismissBomDuplicateError?: () => void;
  onPickResource: (payload: RoutingDragPayload) => void;
  onSelectOp: (opId: number | string) => void;
  onPatchOperation: (opId: number | string, patch: Record<string, unknown>) => void;
  onRoutingTemplateApplied: () => void;
  catalogAddInFlight?: boolean;
};

type MachineCatalogRow = {
  id: number;
  name?: string;
  category?: string | null;
  setupTimeMinutes?: number | null;
  hourlyCost?: number | null;
};

type VendorCatalogRow = {
  id: number;
  vendorName?: string;
  name?: string;
};

export type DrawerOperationCatalogEntry = {
  key: string;
  name: string;
  tag: string;
  searchText: string;
  payload: RoutingDragPayload;
};

function formatCategoryDisplayName(raw: string): string {
  const t = raw.trim();
  if (!t) return t;
  if (t.includes("_")) {
    return t
      .split("_")
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
      .join(" ");
  }
  return t;
}

function normalizeCatalogSearchText(value: string): string {
  return value.toLowerCase().replace(/[_\s-]+/g, " ").trim();
}

function catalogEntryMatchesQuery(entry: DrawerOperationCatalogEntry, query: string): boolean {
  const q = normalizeCatalogSearchText(query);
  if (!q) return true;
  const haystack = normalizeCatalogSearchText([entry.name, entry.searchText, entry.tag].join(" "));
  if (haystack.includes(q)) return true;
  const compactHay = haystack.replace(/\s+/g, "");
  const compactQ = q.replace(/\s+/g, "");
  return compactHay.includes(compactQ);
}

function catalogTagForPayload(payload: RoutingDragPayload, displayName: string): string {
  if (payload.kind === "subcontractor") return "Sub Contractor";
  if (payload.kind === "category") return "Category";
  if (payload.kind === "machine") return "Machine";
  if (displayName.toLowerCase().includes("debur")) return "Debur";
  return "Category";
}

/** All addable routing resources (machines, processes, categories, subcontractors). */
function buildDrawerOperationCatalog(
  machines: unknown[],
  vendors: unknown[],
  workCategories: { id: number; name: string; displayName?: string }[],
  itemOperations: Record<string, unknown>[] = []
): DrawerOperationCatalogEntry[] {
  const out: DrawerOperationCatalogEntry[] = [];
  const keys = new Set<string>();
  const mList = machines as MachineCatalogRow[];
  const vList = vendors as VendorCatalogRow[];

  const pushEntry = (entry: DrawerOperationCatalogEntry) => {
    if (keys.has(entry.key)) return;
    keys.add(entry.key);
    out.push(entry);
  };

  for (const c of workCategories) {
    const rawName = String(c.name || "").trim();
    const display =
      c.displayName && !String(c.displayName).includes("(no machines)")
        ? String(c.displayName)
        : formatCategoryDisplayName(rawName) || `Category ${c.id}`;
    const payload: RoutingDragPayload = { kind: "category", id: c.id, name: rawName || display };
    pushEntry({
      key: `category-${c.id}`,
      name: display,
      searchText: `${rawName} ${display}`,
      tag: catalogTagForPayload(payload, display),
      payload,
    });
  }

  for (const op of itemOperations) {
    const categoryId = Number(op.machineWorkCategoryId ?? op.machine_work_category_id);
    const categoryName = String(
      op.machineWorkCategoryName ?? op.machine_work_category_name ?? op.operationName ?? op.name ?? ""
    ).trim();
    if (Number.isFinite(categoryId) && categoryId > 0) {
      const rawName =
        workCategories.find((c) => c.id === categoryId)?.name?.trim() || categoryName;
      const display = formatCategoryDisplayName(rawName || categoryName);
      const payload: RoutingDragPayload = {
        kind: "category",
        id: categoryId,
        name: rawName || display,
      };
      pushEntry({
        key: `category-${categoryId}`,
        name: display || rawName,
        searchText: `${rawName} ${display} ${categoryName}`,
        tag: catalogTagForPayload(payload, display || rawName),
        payload,
      });
    }

    const opLabel = String(op.operationName || op.name || "").trim();
    if (opLabel && !op.isSubcontracted && !op.vendorId) {
      const byName = workCategories.find(
        (c) =>
          c.name === opLabel ||
          c.name.toLowerCase() === opLabel.toLowerCase() ||
          formatCategoryDisplayName(c.name) === opLabel
      );
      if (byName) {
        const display = formatCategoryDisplayName(byName.name);
        pushEntry({
          key: `category-${byName.id}`,
          name: display,
          searchText: `${byName.name} ${display} ${opLabel}`,
          tag: "Category",
          payload: { kind: "category", id: byName.id, name: byName.name },
        });
      }
    }

    const machineLabel = String(op.machineType ?? op.machineName ?? "").trim();
    if (machineLabel) {
      const machine = mList.find((m) => (m.name || "").trim() === machineLabel);
      if (machine) {
        const payload: RoutingDragPayload = {
          kind: machine.category === "process" ? "process" : "machine",
          id: machine.id,
          name: machineLabel,
          setupTimeMinutes: Number(machine.setupTimeMinutes ?? 0),
          runtimePerUnitMinutes: 0,
          hourlyCost: Number(machine.hourlyCost ?? 0),
        };
        pushEntry({
          key: `${machine.category === "process" ? "process" : "machine"}-${machine.id}`,
          name: machineLabel,
          searchText: machineLabel,
          tag: catalogTagForPayload(payload, machineLabel),
          payload,
        });
      }
    }
  }

  for (const m of mList) {
    const cat = (m.category || "").toLowerCase();
    const name = m.name || "Resource";
    if (cat === "process") {
      const payload: RoutingDragPayload = {
        kind: "process",
        id: m.id,
        name,
        setupTimeMinutes: Number(m.setupTimeMinutes ?? 0),
        runtimePerUnitMinutes: 0,
        hourlyCost: Number(m.hourlyCost ?? 0),
      };
      pushEntry({
        key: `process-${m.id}`,
        name,
        searchText: name,
        tag: catalogTagForPayload(payload, name),
        payload,
      });
    } else if (cat === "subcontractor") {
      const payload: RoutingDragPayload = {
        kind: "subcontractor",
        id: m.id,
        name,
        machineType: name,
      };
      pushEntry({
        key: `sub-mac-${m.id}`,
        name,
        searchText: name,
        tag: catalogTagForPayload(payload, name),
        payload,
      });
    } else {
      const payload: RoutingDragPayload = {
        kind: "machine",
        id: m.id,
        name,
        setupTimeMinutes: Number(m.setupTimeMinutes ?? 0),
        runtimePerUnitMinutes: 0,
        hourlyCost: Number(m.hourlyCost ?? 0),
      };
      pushEntry({
        key: `machine-${m.id}`,
        name,
        searchText: name,
        tag: catalogTagForPayload(payload, name),
        payload,
      });
    }
  }

  for (const v of vList) {
    const name = v.vendorName || v.name || `Vendor #${v.id}`;
    const payload: RoutingDragPayload = {
      kind: "subcontractor",
      id: v.id,
      name,
      vendorId: v.id,
    };
    pushEntry({
      key: `vendor-${v.id}`,
      name,
      searchText: name,
      tag: catalogTagForPayload(payload, name),
      payload,
    });
  }

  const categoryEntries = out.filter((e) => e.payload.kind === "category");
  const otherEntries = out.filter((e) => e.payload.kind !== "category");
  const byName = (a: DrawerOperationCatalogEntry, b: DrawerOperationCatalogEntry) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  categoryEntries.sort(byName);
  otherEntries.sort(byName);
  return [...categoryEntries, ...otherEntries];
}

// bom-drawer-resize: drawer width limits (px)
const BOM_DRAWER_W_KEY = "bomRoutingDrawerWidth";
const BOM_DRAWER_W_MIN = 300;
const BOM_DRAWER_W_MAX = 900;
const BOM_DRAWER_W_DEFAULT = 419;

export const QuotationBomRoutingSideRail: React.FC<Props> = ({
  panel,
  itemId,
  assemblyLabel,
  readOnly,
  bomPickerRevision = 0,
  operations,
  machines,
  vendors,
  workCategories = [],
  onClose,
  onDrawerBack,
  onDrawerTab,
  onPickBom,
  bomDuplicateError = null,
  onDismissBomDuplicateError,
  onPickResource,
  onPatchOperation,
  onRoutingTemplateApplied,
  lineQty = 1,
  routingNotes = "",
  onRoutingNotesChange,
  onRoutingNotesBlur,
  onOpenAddOperations,
  onSelectRoutingOp,
  onDeleteRoutingOp,
  onOpenRoutingOpDetail,
  onReorderRoutingOps,
  currencyCode = "GBP",
  catalogAddInFlight = false,
}) => {
  const open = Boolean(panel);

  // bom-drawer-resize: Routing Setting <-> Bill of Materials ke darmiyan drag se width badlein
  const drawerAsideRef = useRef<HTMLElement | null>(null);
  const [drawerWidth, setDrawerWidth] = useState<number | null>(() => {
    try {
      const raw = window.localStorage.getItem(BOM_DRAWER_W_KEY);
      const n = raw ? Number(raw) : NaN;
      return Number.isFinite(n) && n >= BOM_DRAWER_W_MIN ? n : null;
    } catch {
      return null;
    }
  });
  const [isResizingDrawer, setIsResizingDrawer] = useState(false);

  const clampDrawerWidth = useCallback((w: number) => {
    const parentW = drawerAsideRef.current?.parentElement?.clientWidth ?? window.innerWidth;
    const max = Math.max(BOM_DRAWER_W_MIN, Math.min(parentW - 520, BOM_DRAWER_W_MAX));
    return Math.round(Math.min(Math.max(w, BOM_DRAWER_W_MIN), max));
  }, []);

  const persistDrawerWidth = useCallback((w: number | null) => {
    try {
      if (w == null) window.localStorage.removeItem(BOM_DRAWER_W_KEY);
      else window.localStorage.setItem(BOM_DRAWER_W_KEY, String(w));
    } catch {
      /* storage unavailable */
    }
  }, []);

  const onDrawerResizeStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const aside = drawerAsideRef.current;
    if (!aside) return;
    e.preventDefault();
    const target = e.currentTarget;
    const startX = e.clientX;
    const startW = aside.getBoundingClientRect().width;
    let latest = startW;
    target.setPointerCapture(e.pointerId);
    setIsResizingDrawer(true);
    const onMove = (ev: PointerEvent) => {
      latest = clampDrawerWidth(startW + (ev.clientX - startX));
      setDrawerWidth(latest);
    };
    const onEnd = () => {
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerup", onEnd);
      target.removeEventListener("pointercancel", onEnd);
      setIsResizingDrawer(false);
      persistDrawerWidth(latest);
    };
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerup", onEnd);
    target.addEventListener("pointercancel", onEnd);
  };

  const onDrawerResizeKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const current =
      drawerWidth ?? Math.round(drawerAsideRef.current?.getBoundingClientRect().width ?? BOM_DRAWER_W_DEFAULT);
    const next = clampDrawerWidth(current + (e.key === "ArrowRight" ? 24 : -24));
    setDrawerWidth(next);
    persistDrawerWidth(next);
  };

  const onDrawerResizeReset = () => {
    setDrawerWidth(null);
    persistDrawerWidth(null);
  };

  // bom-main-compact: Bill of Materials area tang ho to CSS compact/tight layout use kare
  useEffect(() => {
    const aside = drawerAsideRef.current;
    const layout = aside?.parentElement;
    if (!aside || !layout) return;
    const update = () => {
      const mainW = layout.clientWidth - aside.offsetWidth;
      layout.dataset.bomMain = mainW < 560 ? "tight" : mainW < 780 ? "compact" : "wide";
      const maxW = Math.max(BOM_DRAWER_W_MIN, Math.min(layout.clientWidth - 520, BOM_DRAWER_W_MAX));
      if (drawerWidth != null && drawerWidth > maxW) setDrawerWidth(maxW);
    };
    update();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const ro = new ResizeObserver(update);
    ro.observe(layout);
    ro.observe(aside);
    return () => ro.disconnect();
  }, [open, drawerWidth]);
  const drawer = panel?.view === "drawer" ? panel : null;
  const drawerTab = drawer?.drawerTab ?? "items";

  const [showBomCreateFields, setShowBomCreateFields] = React.useState(false);

  React.useEffect(() => {
    if (!open) setShowBomCreateFields(false);
  }, [open]);

  const [opSearch, setOpSearch] = useState("");

  React.useEffect(() => {
    if (!open) setOpSearch("");
  }, [open]);

  const operationCatalog = useMemo(
    () => buildDrawerOperationCatalog(machines, vendors, workCategories, operations),
    [machines, vendors, workCategories, operations]
  );

  const filteredCatalog = useMemo(() => {
    const q = opSearch.trim();
    if (!q) return operationCatalog;
    return operationCatalog.filter((entry) => catalogEntryMatchesQuery(entry, q));
  }, [operationCatalog, opSearch]);

  const detailOp = useMemo(() => {
    if (!drawer?.opId) return null;
    return operations.find((op) => String(op.id) === String(drawer.opId)) ?? null;
  }, [drawer?.opId, operations]);

  const drawerChrome = (
    <>
      <header className="q-bom-routing-overlay__drawer-panel-header">
        <button
          type="button"
          className="q-bom-routing-overlay__drawer-close"
          onClick={() => (onDrawerBack ? onDrawerBack() : onClose())}
          aria-label={onDrawerBack ? "Back" : "Close"}
        >
          <X className="h-4 w-4" strokeWidth={2.25} />
        </button>
        <span
          className={`q-bom-routing-overlay__drawer-panel-header-code${
            drawerTab === "routingSetting" ? " q-bom-routing-overlay__drawer-panel-header-code--plain" : ""
          }`}
        >
          {drawerTab === "routingSetting" ? "Routing Setting" : assemblyLabel}
        </span>
        {drawerTab !== "routingSetting" && drawerTab !== "operationDetail" ? (
          <button
            type="button"
            className="q-bom-routing-overlay__drawer-show-routing"
            onClick={() => onDrawerTab("routingSetting")}
          >
            Show Operation
          </button>
        ) : null}
      </header>

      {drawerTab !== "routingSetting" ? (
      <div className="q-bom-routing-overlay__drawer-segment-wrap">
        <div className="q-bom-routing-overlay__drawer-segment" role="tablist" aria-label="Drawer sections">
          <button
            type="button"
            role="tab"
            aria-selected={drawerTab === "items"}
            className={drawerTab === "items" ? "is-active" : ""}
            onClick={() => onDrawerTab("items")}
          >
            Items
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={drawerTab === "operations"}
            className={drawerTab === "operations" ? "is-active" : ""}
            onClick={() => onDrawerTab("operations")}
          >
            Operations
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={drawerTab === "template"}
            className={drawerTab === "template" ? "is-active" : ""}
            onClick={() => onDrawerTab("template")}
          >
            Templates
          </button>
        </div>
      </div>
      ) : null}
    </>
  );

  return (
    <aside
      ref={drawerAsideRef}
      className={`q-bom-routing-overlay__drawer${open ? " is-open" : ""}${isResizingDrawer ? " is-resizing" : ""}`}
      style={drawerWidth ? ({ "--bom-drawer-w": `${drawerWidth}px` } as React.CSSProperties) : undefined}
      aria-hidden={!open}
    >
      {open ? (
        <div
          className="q-bom-routing-overlay__drawer-resize-handle"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize Routing Setting panel"
          aria-valuemin={BOM_DRAWER_W_MIN}
          aria-valuemax={BOM_DRAWER_W_MAX}
          aria-valuenow={drawerWidth ?? BOM_DRAWER_W_DEFAULT}
          tabIndex={0}
          title="Drag to resize (double-click to reset)"
          onPointerDown={onDrawerResizeStart}
          onKeyDown={onDrawerResizeKey}
          onDoubleClick={onDrawerResizeReset}
        >
          <span className="q-bom-routing-overlay__drawer-resize-grip">
            <GripVertical size={10} aria-hidden />
          </span>
        </div>
      ) : null}
      <div className="q-bom-routing-overlay__drawer-inner">
        {open ? (
          <>
            {drawerChrome}

            <div className="q-bom-routing-overlay__drawer-body">
              {drawerTab === "items" ? (
                <div className="q-bom-routing-overlay__bom-selection-card">
                  <div className="q-bom-routing-overlay__bom-selection-card-head">
                    <div className="q-bom-routing-overlay__bom-selection-card-leading">
                      <span className="q-bom-routing-overlay__bom-selection-card-icon" aria-hidden>
                        <img src={bomComponentSelectionIcon} alt="" width={18} height={18} />
                      </span>
                      <span className="q-bom-routing-overlay__bom-selection-card-title">
                        BOM Components Selection
                      </span>
                    </div>
                    {!readOnly ? (
                      <button
                        type="button"
                        className={`q-bom-routing-overlay__bom-selection-create${
                          showBomCreateFields ? " is-active" : ""
                        }`}
                        onClick={() => setShowBomCreateFields((v) => !v)}
                        aria-expanded={showBomCreateFields}
                      >
                        Create
                      </button>
                    ) : null}
                  </div>

                  {showBomCreateFields ? (
                    <div className="q-bom-routing-overlay__bom-v2-picker">
                      <BomRawMaterialSizePicker
                        key={bomPickerRevision}
                        embedded
                        bomTabLayout
                        quotationDrawerLayout
                        disabled={readOnly}
                        onSelect={(item) => {
                          onDismissBomDuplicateError?.();
                          void onPickBom(item);
                        }}
                      />
                      {bomDuplicateError ? (
                        <div
                          role="alert"
                          className="q-bom-routing-overlay__bom-duplicate-error"
                        >
                          <span>{bomDuplicateError}</span>
                          <button
                            type="button"
                            className="q-bom-routing-overlay__bom-duplicate-error-dismiss"
                            aria-label="Dismiss"
                            onClick={() => onDismissBomDuplicateError?.()}
                          >
                            ×
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <p className="q-bom-routing-overlay__bom-selection-hint">
                      Click <strong>Create</strong> to search catalog parents, pick a size variation, and add
                      components — same flow as the item BOM tab.
                    </p>
                  )}
                </div>
              ) : drawerTab === "routingSetting" ? (
                <QuotationRoutingSettingPanel
                  operations={operations}
                  lineQty={lineQty}
                  readOnly={readOnly}
                  selectedOpId={drawer?.opId}
                  routingNotes={routingNotes}
                  onRoutingNotesChange={(v) => onRoutingNotesChange?.(v)}
                  onRoutingNotesBlur={onRoutingNotesBlur}
                  onAddOperations={() => onOpenAddOperations?.()}
                  onSelectOp={(opId) => onSelectRoutingOp?.(opId)}
                  onDeleteOp={(opId) => onDeleteRoutingOp?.(opId)}
                  onOpenOpDetail={(opId) => onOpenRoutingOpDetail?.(opId)}
                  onReorderOps={(from, to) => onReorderRoutingOps?.(from, to)}
                />
              ) : drawerTab === "operationDetail" ? (
                <QuotationRoutingOperationDetailPanel
                  op={detailOp}
                  currencyCode={currencyCode}
                  machines={machines as { id: number; name?: string; hourlyCost?: number | null }[]}
                  workCategories={workCategories}
                  readOnly={readOnly}
                  onPatch={(patch) => {
                    if (drawer?.opId != null) {
                      void onPatchOperation(drawer.opId, patch);
                    }
                  }}
                />
              ) : drawerTab === "template" ? (
                <div className="q-bom-routing-overlay__rail-panel q-bom-routing-overlay__rail-panel--template">
                  <RoutingTemplatePanel
                    layout="quotationDrawer"
                    itemId={itemId}
                    operationCount={operations.length}
                    hasExistingRouting={operations.length > 0}
                    onApplied={onRoutingTemplateApplied}
                  />
                </div>
              ) : (
                <div className="q-bom-routing-overlay__drawer-ops">
                  <div className="q-bom-routing-overlay__drawer-op-search-wrap">
                    <input
                      type="search"
                      className="q-bom-routing-overlay__drawer-op-search"
                      placeholder="Search Operations"
                      value={opSearch}
                      onChange={(e) => setOpSearch(e.target.value)}
                      aria-label="Search operations"
                    />
                    <Search
                      className="q-bom-routing-overlay__drawer-op-search-icon"
                      aria-hidden
                      strokeWidth={2}
                    />
                  </div>

                  <ul className="q-bom-routing-overlay__drawer-op-list">
                    {filteredCatalog.length === 0 ? (
                      <li className="q-bom-routing-overlay__drawer-op-empty">
                        {operationCatalog.length === 0
                          ? "No operations in catalog."
                          : "No matching operations."}
                      </li>
                    ) : null}
                    {filteredCatalog.map((entry) => (
                      <li key={entry.key}>
                        <button
                          type="button"
                          className="q-bom-routing-overlay__drawer-op-card"
                          disabled={readOnly || catalogAddInFlight}
                          onClick={() => {
                            if (readOnly || catalogAddInFlight) return;
                            onPickResource(entry.payload);
                          }}
                        >
                          <span
                            className="q-bom-routing-overlay__drawer-op-grip"
                            aria-hidden
                            draggable={!readOnly && !catalogAddInFlight}
                            onDragStart={(e) => {
                              if (readOnly || catalogAddInFlight) {
                                e.preventDefault();
                                return;
                              }
                              setRoutingDragData(e, entry.payload);
                            }}
                          >
                            <img
                              src={drawerOpChevronIcon}
                              alt=""
                              className="q-bom-routing-overlay__drawer-op-chevron"
                              width={14}
                              height={14}
                              draggable={false}
                            />
                          </span>
                          <span className="q-bom-routing-overlay__drawer-op-name">{entry.name}</span>
                          <span className="q-bom-routing-overlay__drawer-op-tag">{entry.tag}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </>
        ) : null}
      </div>
    </aside>
  );
};