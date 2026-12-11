import React, { useEffect, useMemo, useRef, useState } from "react";
import { X, Loader2, Search, AlertTriangle, CheckCircle2 } from "lucide-react";
import { LayoutListIcon } from "../ui/animated-icons/LayoutListIcon";
import { NotebookPenIcon } from "../ui/animated-icons/NotebookPenIcon";
import { HandshakeIcon, ClockIcon, type MenuIconHandle } from "../ui/animated-icons/MenuIcons";
import toast from "react-hot-toast";
import { api } from "../../lib/api";
import { quotationService } from "../../api/quotationService";
import type { CatalogItem, QuotationLineItem } from "../../types/quotation.types";
import { documentAlreadyAttached, type LineDocumentFile } from "../../lib/lineDocuments";
import { getCurrencySymbol, lineFieldsFromItemCost } from "../../lib/quotationMath";
import {
  focusQuotationFieldControl,
  getQuotationFieldFillClass,
} from "./quotationFieldUtils";
import { QuotationAnchoredMenu } from "./QuotationAnchoredMenu";
import { QuotationFieldSelect } from "./QuotationFieldSelect";
import { CatalogSearchResultRow } from "./CatalogSearchResultRow";
import { CatalogItemSearchField } from "./design/CatalogItemSearchField";
import { QDatePicker } from "./design/QDatePicker";
import { QuotationItemAttachmentsField, type UploadProgressInfo } from "./QuotationItemAttachmentsField";
import { getVendorDisplayName, type VendorOption } from "../shared/SearchableVendorSelect";
import { vendorService } from "../../api/vendorService";
import { SubcontractVendorSummary } from "./SubcontractVendorSummary";
import { bomService } from "../../api/bomService";
import { parseFreeIssueComponentIds } from "../../lib/freeIssueItemCost";
import { FreeIssueBomSelector } from "./FreeIssueBomSelector";

export type DrawerItemMode = "catalog" | "item" | "manual" | "subcontract" | "temporary";

type CatalogCommittedSnapshot = {
  itemNumber: string;
  itemDescription: string;
  markupPct: string;
  quantity: string;
  initialRevision: string;
  itemOrigin: string;
  unitType: string;
  unitOfMeasure: string;
  unitPrice: number;
  leadTime: string;
  selectedCatalogId: number;
  lotTracked: boolean;
  attachedFiles: LineDocumentFile[];
  freeIssue: boolean;
  freeIssueEta: string;
};

const LEAD_TIME_OPTIONS = [
  "1-2 weeks",
  "3-4 weeks",
  "4-6 weeks",
  "6-8 weeks",
  "8-10 weeks",
  "10-12 weeks",
];

interface Props {
  mode?: DrawerItemMode;
  currencyCode?: string;
  onClose?: () => void;
  quotationStatus?: string;
  /** Match canvas / SO: formula material pricing gate for getItemCost. */
  useMaterialFormulaPricing?: boolean;
  onAddItem: (item: QuotationLineItem) => void;
  initialItem?: QuotationLineItem | null;
  onUpdateItem?: (key: string, patch: Partial<QuotationLineItem>) => void;
  /** Controls CTA copy and line-attachment upload entity type. */
  lineEntity?: "quotation" | "sales_order" | "purchase_order";
}

/** Same date picker as Deliverables Timeline. Greyed out until "Free Issue Material" is ticked. */
function MaterialEtaDateField({
  id,
  value,
  onChange,
  enabled,
}: {
  id: string;
  value: string;
  onChange: (next: string) => void;
  enabled: boolean;
}) {
  return (
    <div id={id} className={`q-material-eta-field min-w-0${enabled ? " is-enabled" : ""}`}>
      <QDatePicker
        label="Material ETA"
        required={enabled}
        readOnly={!enabled}
        value={enabled ? value : ""}
        onChange={onChange}
      />
    </div>
  );
}

export const CreateManualItemCard: React.FC<Props> = ({
  mode = "manual",
  currencyCode = "GBP",
  onClose,
  quotationStatus = "Draft",
  useMaterialFormulaPricing = false,
  onAddItem,
  initialItem,
  onUpdateItem,
  lineEntity = "quotation",
}) => {
  const isSalesOrderLine = lineEntity === "sales_order";
  const isPurchaseOrderLine = lineEntity === "purchase_order";
  // Form State
  const [itemNumber, setItemNumber] = useState("");
  const [itemDescription, setItemDescription] = useState("");
  const [markupPct, setMarkupPct] = useState("0.00%");
  const [quantity, setQuantity] = useState("1");
  const [initialRevision, setInitialRevision] = useState("");
  const [itemOrigin, setItemOrigin] = useState("Make");
  const [unitType, setUnitType] = useState("");
  const [unitOfMeasure, setUnitOfMeasure] = useState("EA");
  const [unitPrice, setUnitPrice] = useState<number>(0);
  const [leadTime, setLeadTime] = useState("");
  const [selectedCatalogId, setSelectedCatalogId] = useState<number | null>(null);
  const [selectedVendorId, setSelectedVendorId] = useState<number | null>(null);
  const [allVendors, setAllVendors] = useState<VendorOption[]>([]);

  // Autocomplete search for Catalog Items when mode === "item"
  const [catalogSearchResults, setCatalogSearchResults] = useState<CatalogItem[]>([]);
  const [searchingCatalog, setSearchingCatalog] = useState(false);
  const [showCatalogDropdown, setShowCatalogDropdown] = useState(false);
  const catalogSearchRef = useRef<HTMLDivElement>(null);
  const catalogCommittedRef = useRef<CatalogCommittedSnapshot | null>(null);

  // Toggles
  const [lotTracked, setLotTracked] = useState(true);
  const [freeIssue, setFreeIssue] = useState(false);
  const [freeIssueEta, setFreeIssueEta] = useState("");
  const [bomComponents, setBomComponents] = useState<any[]>([]);
  const [selectedFreeIssueComponents, setSelectedFreeIssueComponents] = useState<number[]>([]);

  // Attachments
  const [attachedFiles, setAttachedFiles] = useState<LineDocumentFile[]>([]);
  const [attachmentError, setAttachmentError] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgressInfo | null>(null);
  const [saving, setSaving] = useState(false);
  const [cardExiting, setCardExiting] = useState(false);
  /** Temporary flow: name collides with an existing catalog item. */
  const [tempNameExists, setTempNameExists] = useState(false);
  const [checkingTempName, setCheckingTempName] = useState(false);
  const tempNameCheckSeq = useRef(0);
  /** Live BOM+routing unit cost for catalog/calculator picks (not list price). */
  const [costLoading, setCostLoading] = useState(false);
  const catalogCostSeq = useRef(0);

  useEffect(() => {
    setTempNameExists(false);
    setCheckingTempName(false);
    setShowCatalogDropdown(false);
    setCatalogSearchResults([]);
    tempNameCheckSeq.current += 1;
  }, [mode]);

  useEffect(() => {
    if (initialItem) {
      setItemNumber(initialItem.item_title || "");
      setItemDescription(initialItem.item_subtitle || "");
      setMarkupPct(
        initialItem.markup_pct != null
          ? `${initialItem.markup_pct}%`
          : "0.00%"
      );
      setQuantity(String(initialItem.quantity || 1));
      setInitialRevision(initialItem.item?.revision || "");
      if (initialItem.is_subcontracted || initialItem.pricingMode === "subcon") {
        setItemOrigin("Subcontract");
      } else if ((initialItem.item as any)?.item_origin) {
        setItemOrigin((initialItem.item as any).item_origin);
      } else if ((initialItem.item as any)?.item_type === "Buy") {
        setItemOrigin("Buy");
      } else {
        setItemOrigin("Make");
      }
      setUnitType(
        (initialItem.item as any)?.inventory_category ||
        (initialItem.item as any)?.unit_type ||
        ""
      );
      setUnitOfMeasure(initialItem.item?.unit_of_measure || "EA");
      setUnitPrice(Number(initialItem.price || 0));
      setLeadTime(initialItem.lead_time || initialItem.leadTime || "");
      setSelectedCatalogId(initialItem.itemId || null);
      setAttachedFiles(initialItem.documents || []);
      if (typeof initialItem.item?.lot_tracked === "boolean") {
        setLotTracked(initialItem.item.lot_tracked);
      }
      setFreeIssue(Boolean(initialItem.free_issue));
      setFreeIssueEta(initialItem.free_issue_eta || "");
      setSelectedVendorId(initialItem.vendor_id ?? null);
    } else {
      setItemNumber("");
      setItemDescription("");
      setMarkupPct("0.00%");
      setQuantity("1");
      setInitialRevision("");
      setItemOrigin(mode === "subcontract" ? "Subcontract" : "Make");
      setUnitType("");
      setUnitOfMeasure("EA");
      setUnitPrice(0);
      setLeadTime("");
      setSelectedCatalogId(null);
      setAttachedFiles([]);
      setFreeIssue(false);
      setFreeIssueEta("");
      setSelectedVendorId(null);
      catalogCommittedRef.current = null;
    }
  }, [initialItem, mode]);

  useEffect(() => {
    if (mode !== "subcontract") return;
    let cancelled = false;
    vendorService
      .getAllVendors()
      .then((res) => {
        if (cancelled || !res.ok) return;
        setAllVendors((res.vendors || []) as VendorOption[]);
      })
      .catch(() => {
        if (!cancelled) setAllVendors([]);
      });
    return () => {
      cancelled = true;
    };
  }, [mode]);

  useEffect(() => {
    const catalogMode =
      mode === "item" || mode === "catalog" || mode === "manual" || mode === "subcontract";
    if (!catalogMode || !initialItem?.itemId) {
      if (!initialItem) catalogCommittedRef.current = null;
      return;
    }
    const origin =
      initialItem.is_subcontracted || initialItem.pricingMode === "subcon"
        ? "Subcontract"
        : (initialItem.item as { item_origin?: string; item_type?: string })?.item_origin ||
        ((initialItem.item as { item_type?: string })?.item_type === "Buy" ? "Buy" : "Make");
    catalogCommittedRef.current = {
      itemNumber: initialItem.item_title || "",
      itemDescription: initialItem.item_subtitle || "",
      markupPct:
        initialItem.markup_pct != null ? `${initialItem.markup_pct}%` : "0.00%",
      quantity: String(initialItem.quantity || 1),
      initialRevision: initialItem.item?.revision || "",
      itemOrigin: origin,
      unitType:
        (initialItem.item as { inventory_category?: string; unit_type?: string })
          ?.inventory_category ||
        (initialItem.item as { unit_type?: string })?.unit_type ||
        "",
      unitOfMeasure: initialItem.item?.unit_of_measure || "EA",
      unitPrice: Number(initialItem.price || 0),
      leadTime: initialItem.lead_time || initialItem.leadTime || "",
      selectedCatalogId: initialItem.itemId,
      lotTracked:
        typeof initialItem.item?.lot_tracked === "boolean"
          ? initialItem.item.lot_tracked
          : true,
      attachedFiles: initialItem.documents || [],
      freeIssue: Boolean(initialItem.free_issue),
      freeIssueEta: initialItem.free_issue_eta || "",
    };
    if (initialItem.free_issue_components) {
      setSelectedFreeIssueComponents(parseFreeIssueComponentIds(initialItem.free_issue_components));
    }
  }, [initialItem, mode]);

  useEffect(() => {
    let cancelled = false;
    const catId = selectedCatalogId ?? initialItem?.itemId;
    if (!catId) {
      setBomComponents([]);
      return;
    }
    void bomService
      .explodeBom(catId, 1)
      .then((comps) => {
        if (cancelled) return;
        const list = comps || [];
        setBomComponents(list);
        const explicitlyCleared =
          String(initialItem?.free_issue_components || "").trim() === "[]";
        if (
          freeIssue &&
          !explicitlyCleared &&
          list.length > 0 &&
          selectedFreeIssueComponents.length === 0
        ) {
          setSelectedFreeIssueComponents(list.map((c: any) => c.componentItemId));
        }
      })
      .catch(() => {
        if (!cancelled) setBomComponents([]);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCatalogId, initialItem?.itemId]);

  const isCatalog = mode === "item" || mode === "catalog";
  const isManualMode = mode === "manual";
  const isSubconMode = mode === "subcontract";
  const isTemporaryMode = mode === "temporary";
  const usesListPickLayout = isCatalog || isManualMode || isSubconMode;

  /**
   * Catalog/calculator lines use live BOM+routing cost — not items.perUnitPrice.
   * New make items often keep list price at 0 even after BOM/routing are filled.
   */
  const refreshCatalogUnitCost = async (
    catalogId: number,
    qtyRaw: number,
    freeIssueFlag: boolean,
    freeIssueComps?: number[]
  ): Promise<number> => {
    const seq = ++catalogCostSeq.current;
    setCostLoading(true);
    try {
      const qty = Math.max(1, Math.floor(qtyRaw) || 1);
      const compsToUse = freeIssueComps ?? selectedFreeIssueComponents;
      const hasBomSelection = bomComponents.length > 0 || freeIssueComps !== undefined;
      const effectiveFreeIssue =
        freeIssueFlag && (!hasBomSelection || compsToUse.length > 0);
      const cost = await quotationService.getItemCost(catalogId, qty, {
        freeIssue: effectiveFreeIssue,
        freeIssueComponents:
          effectiveFreeIssue && compsToUse.length > 0 ? compsToUse : undefined,
        useMaterialFormulaPricing,
      });
      if (seq !== catalogCostSeq.current) return 0;
      const priced = lineFieldsFromItemCost(cost, qty, 0);
      const liveUnit = Number(priced.price) || 0;
      const fallbackStored =
        catalogCommittedRef.current?.selectedCatalogId === catalogId
          ? Number(catalogCommittedRef.current.unitPrice) || 0
          : 0;
      const unit = liveUnit > 0 ? liveUnit : fallbackStored;
      setUnitPrice(unit);
      if (catalogCommittedRef.current && catalogCommittedRef.current.selectedCatalogId === catalogId) {
        catalogCommittedRef.current = {
          ...catalogCommittedRef.current,
          unitPrice: unit,
        };
      }
      return unit;
    } catch {
      if (seq === catalogCostSeq.current) {
        toast.error("Could not calculate BOM + routing cost for this item.");
      }
      return 0;
    } finally {
      if (seq === catalogCostSeq.current) setCostLoading(false);
    }
  };

  const defaultCatalogOrigin = () =>
    mode === "subcontract" ? "Subcontract" : "Make";

  const clearCatalogDerivedFields = () => {
    setItemDescription("");
    setMarkupPct("0.00%");
    setQuantity("1");
    setInitialRevision("");
    setItemOrigin(defaultCatalogOrigin());
    setUnitType("");
    setUnitOfMeasure("EA");
    setUnitPrice(0);
    setLeadTime("");
    setSelectedCatalogId(null);
    setAttachedFiles([]);
    setLotTracked(true);
    setFreeIssue(false);
    setFreeIssueEta("");
    setSelectedFreeIssueComponents([]);
    setBomComponents([]);
    setSelectedVendorId(null);
    catalogCommittedRef.current = null;
  };

  const restoreCatalogCommitted = () => {
    const snap = catalogCommittedRef.current;
    if (!snap) return;
    setItemNumber(snap.itemNumber);
    setItemDescription(snap.itemDescription);
    setMarkupPct(snap.markupPct);
    setQuantity(snap.quantity);
    setInitialRevision(snap.initialRevision);
    setItemOrigin(snap.itemOrigin);
    setUnitType(snap.unitType);
    setUnitOfMeasure(snap.unitOfMeasure);
    setUnitPrice(snap.unitPrice);
    setLeadTime(snap.leadTime);
    setSelectedCatalogId(snap.selectedCatalogId);
    setLotTracked(snap.lotTracked);
    setAttachedFiles(snap.attachedFiles);
    setFreeIssue(snap.freeIssue);
    setFreeIssueEta(snap.freeIssueEta);
  };

  const handleCatalogDropdownClose = () => {
    setShowCatalogDropdown(false);
    if (!usesListPickLayout) return;
    const q = itemNumber.trim();
    if (!q) {
      if (catalogCommittedRef.current != null || selectedCatalogId != null) {
        clearCatalogDerivedFields();
      }
      setItemNumber("");
      return;
    }
    const snap = catalogCommittedRef.current;
    if (snap && q !== snap.itemNumber) {
      restoreCatalogCommitted();
    }
  };

  const handleSearchCatalog = async (query: string) => {
    setItemNumber(query);
    if (isTemporaryMode) {
      setTempNameExists(false);
      setShowCatalogDropdown(false);
      setCatalogSearchResults([]);
      return;
    }
    if (!usesListPickLayout) return;
    if (!query.trim()) {
      if (catalogCommittedRef.current != null || selectedCatalogId != null) {
        clearCatalogDerivedFields();
      }
      setItemNumber("");
      void loadCatalogResults("");
      return;
    }

    void loadCatalogResults(query);
  };

  /** Loads dropdown rows. Empty query = first items (browse), so the list shows on click. */
  const catalogSearchSeq = useRef(0);
  const catalogOpenAtRef = useRef(0);
  const loadCatalogResults = async (query: string) => {
    const seq = ++catalogSearchSeq.current;
    const q = query.trim();
    setSearchingCatalog(true);
    setShowCatalogDropdown(true);
    try {
      const results = await quotationService.searchItems(
        q,
        true,
        false,
        q ? undefined : { browse: true }
      );
      if (seq !== catalogSearchSeq.current) return;
      setCatalogSearchResults(results || []);
    } catch {
      if (seq === catalogSearchSeq.current) setCatalogSearchResults([]);
    } finally {
      if (seq === catalogSearchSeq.current) setSearchingCatalog(false);
    }
  };

  /** Open dropdown on click/focus (like Details > Customer). Guard avoids focus+click double load. */
  const openCatalogDropdown = () => {
    if (!usesListPickLayout || isTemporaryMode) return;
    const now = Date.now();
    if (now - catalogOpenAtRef.current < 300) return;
    catalogOpenAtRef.current = now;
    void loadCatalogResults(itemNumber);
  };

  const catalogNameMatches = (it: CatalogItem, name: string) => {
    const n = name.trim().toLowerCase();
    if (!n) return false;
    const candidates = [it.itemName, it.itemTitle, it.itemId]
      .map((v) => String(v || "").trim().toLowerCase())
      .filter(Boolean);
    return candidates.includes(n);
  };

  /** Temporary items: after name entry, block if a catalog item already uses that name. */
  const validateTemporaryItemName = async (rawName: string) => {
    const name = rawName.trim();
    if (!isTemporaryMode) return;
    if (!name) {
      setTempNameExists(false);
      setCheckingTempName(false);
      return;
    }
    const seq = ++tempNameCheckSeq.current;
    setCheckingTempName(true);
    try {
      const results = await quotationService.searchItems(name, true, false);
      if (seq !== tempNameCheckSeq.current) return;
      const exists = (results || []).some((it) => catalogNameMatches(it, name));
      setTempNameExists(exists);
    } catch {
      if (seq === tempNameCheckSeq.current) setTempNameExists(false);
    } finally {
      if (seq === tempNameCheckSeq.current) setCheckingTempName(false);
    }
  };

  const handleSelectCatalogItem = (it: CatalogItem) => {
    const title = it.itemName || it.itemTitle || "";
    const description = it.itemSubtitle || (it as any).description || "";

    const nextUnitOfMeasure = it.unit_of_measure || unitOfMeasure;
    const nextUnitType = it.inventory_category || it.item_type || unitType;

    const originRaw = (it as any).origin || it.item_type || "";
    let nextOrigin = itemOrigin;
    if (originRaw) {
      const lower = originRaw.toLowerCase();
      if (lower.includes("buy")) nextOrigin = "Buy";
      else if (lower.includes("subcon")) nextOrigin = "Subcontract";
      else if (lower.includes("free issue")) nextOrigin = "Free Issue";
      else nextOrigin = "Make";
    }

    const nextRevision = it.revision || "";
    const nextLotTracked =
      typeof it.lot_tracked === "boolean" ? it.lot_tracked : lotTracked;
    const listPrice = Number(it.perUnitPrice ?? it.default_unit_price ?? 0);

    let nextAttached: LineDocumentFile[] = [];
    if (it.attachments) {
      let rawList: any[] = [];
      if (Array.isArray(it.attachments)) rawList = it.attachments;
      else if (typeof it.attachments === "string") {
        try {
          rawList = JSON.parse(it.attachments);
        } catch {
          rawList = [it.attachments];
        }
      }
      if (Array.isArray(rawList) && rawList.length > 0) {
        nextAttached = rawList
          .map((att: any) => {
            if (typeof att === "string") {
              const name = att.split(/[/\\]/).pop() || "Document";
              return { name, path: att };
            }
            return {
              name: att.name || att.path?.split(/[/\\]/).pop() || "Document",
              path: att.path || att.filePath || "",
            };
          })
          .filter((f) => f.path);
      }
    }

    setItemNumber(title);
    setItemDescription(description);
    setSelectedCatalogId(it.id);
    setUnitOfMeasure(nextUnitOfMeasure);
    setUnitType(nextUnitType);
    setItemOrigin(nextOrigin);
    setInitialRevision(nextRevision);
    setLotTracked(nextLotTracked);
    if (isSubconMode) {
      nextOrigin = "Subcontract";
    }

    // Manual/subcon: user enters price. Catalog: start from list price, then overwrite with BOM+routing.
    setUnitPrice(isManualMode || isSubconMode ? 0 : listPrice);
    setAttachedFiles(nextAttached);

    if (usesListPickLayout) {
      catalogCommittedRef.current = {
        itemNumber: title,
        itemDescription: description,
        markupPct,
        quantity,
        initialRevision: nextRevision,
        itemOrigin: isSubconMode ? "Subcontract" : nextOrigin,
        unitType: nextUnitType,
        unitOfMeasure: nextUnitOfMeasure,
        unitPrice: isManualMode || isSubconMode ? 0 : listPrice,
        leadTime,
        selectedCatalogId: it.id,
        lotTracked: nextLotTracked,
        attachedFiles: nextAttached,
        freeIssue,
        freeIssueEta,
      };
    }

    setShowCatalogDropdown(false);

    if (isCatalog) {
      const qty = Math.max(1, parseInt(quantity, 10) || 1);
      void refreshCatalogUnitCost(it.id, qty, freeIssue);
    }
  };

  const headerIconRef = useRef<MenuIconHandle>(null);
  useEffect(() => {
    const t = window.setTimeout(() => headerIconRef.current?.startAnimation(), 250);
    return () => window.clearTimeout(t);
  }, [mode]);

  const selectedVendor = useMemo(
    () => allVendors.find((v) => Number(v.id) === Number(selectedVendorId)) ?? null,
    [allVendors, selectedVendorId]
  );

  const isEditing = Boolean(initialItem);
  const addButtonLabel = isEditing
    ? isPurchaseOrderLine
      ? "Update Purchase Order Item"
      : isSalesOrderLine
        ? "Update Sales Order Item"
        : "Update Quotation Item"
    : isPurchaseOrderLine
      ? "Add to Purchase Order"
      : isSalesOrderLine
        ? "Add to Sales Order"
        : "Add to Quotation";
  const headerTitle = isEditing
    ? isCatalog
      ? "Edit Catalogue Item"
      : mode === "subcontract"
        ? "Edit Subcontract Item"
        : mode === "temporary"
          ? "Edit Temporary Item"
          : "Edit Manual Item"
    : isCatalog
      ? isPurchaseOrderLine
        ? "Create Inventory Item"
        : "Add Catalogue Item"
      : mode === "subcontract"
        ? "Create Subcontract Item"
        : mode === "temporary"
          ? "Create Temporary Item"
          : "Add Manual Item";

  const handleFileUpload = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (!files.length) return;

    const seenFiles: LineDocumentFile[] = [...attachedFiles];
    for (let fileIdx = 0; fileIdx < files.length; fileIdx++) {
      const file = files[fileIdx];
      if (documentAlreadyAttached(seenFiles, file.name)) {
        toast.error(`"${file.name}" is already attached.`);
        continue;
      }

      setUploading(true);
      setUploadProgress({ name: file.name, percent: null, index: fileIdx + 1, total: files.length });
      try {
        const form = new FormData();
        form.append(
          "entityType",
          isPurchaseOrderLine ? "PurchaseOrder" : isSalesOrderLine ? "SalesOrder" : "Quotation"
        );
        form.append("file", file);

        const res = await api.post("/api/uploads", form, {
          headers: { "Content-Type": "multipart/form-data" },
          // capped at 99%: 100% is shown only once the server has answered
          onUploadProgress: (ev) => {
            const pct = ev.total ? Math.min(99, Math.round((ev.loaded / ev.total) * 100)) : null;
            setUploadProgress({ name: file.name, percent: pct, index: fileIdx + 1, total: files.length });
          },
        });

        const path = res.data?.filePath || res.data?.path;
        if (!path) throw new Error("Upload failed");

        seenFiles.push({ name: file.name, path });
        setUploadProgress({ name: file.name, percent: 100, index: fileIdx + 1, total: files.length });
        setAttachedFiles((prev) => {
          const next = [...prev, { name: file.name, path }];
          if (catalogCommittedRef.current) {
            catalogCommittedRef.current = {
              ...catalogCommittedRef.current,
              attachedFiles: next,
            };
          }
          return next;
        });
        setAttachmentError(false);
        toast.success(`Attached "${file.name}"`);
        // keep 100% visible for a moment so the bar animation finishes
        await new Promise((resolve) => setTimeout(resolve, 600));
      } catch (err: any) {
        toast.error(err?.response?.data?.message || `Failed to upload "${file.name}".`);
      } finally {
        setUploading(false);
        setUploadProgress(null);
      }
    }
  };

  const handleRemoveFile = (index: number) => {
    setAttachedFiles((prev) => {
      const next = prev.filter((_, i) => i !== index);
      if (catalogCommittedRef.current) {
        catalogCommittedRef.current = {
          ...catalogCommittedRef.current,
          attachedFiles: next,
        };
      }
      return next;
    });
  };

  const parsedQty = useMemo(() => parseInt(quantity, 10), [quantity]);

  useEffect(() => {
    if (!isCatalog || !selectedCatalogId) return;
    if (!Number.isFinite(parsedQty) || parsedQty < 1) return;
    void refreshCatalogUnitCost(selectedCatalogId, parsedQty, freeIssue);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refreshCatalogUnitCost is stable enough for this pick
  }, [isCatalog, selectedCatalogId, parsedQty, freeIssue, useMaterialFormulaPricing]);

  const listPickCanAdd = useMemo(() => {
    if (!usesListPickLayout) return true;
    const base =
      itemNumber.trim().length > 0 &&
      unitPrice > 0 &&
      !costLoading &&
      Number.isFinite(parsedQty) &&
      parsedQty >= 1 &&
      leadTime.trim().length > 0;
    if (isEditing) return base;
    const freeIssueOk = !freeIssue || Boolean(freeIssueEta.trim());
    const vendorOk = !isSubconMode || selectedVendorId != null;
    return Boolean(selectedCatalogId) && base && freeIssueOk && vendorOk;
  }, [
    usesListPickLayout,
    isSubconMode,
    isEditing,
    selectedCatalogId,
    selectedVendorId,
    itemNumber,
    unitPrice,
    costLoading,
    parsedQty,
    leadTime,
    freeIssue,
    freeIssueEta,
  ]);

  const finishCatalogAdd = (newLine: QuotationLineItem) => {
    toast.success(
      isPurchaseOrderLine
        ? "Item added to purchase order."
        : isSalesOrderLine
          ? "Item added to sales order."
          : "Item added to quotation."
    );
    setCardExiting(true);
    window.setTimeout(() => {
      onAddItem(newLine);
      setItemNumber("");
      setItemDescription("");
      setMarkupPct("0.00%");
      setQuantity("1");
      setInitialRevision("");
      setUnitType("");
      setUnitOfMeasure("EA");
      setUnitPrice(0);
      setLeadTime("");
      setSelectedCatalogId(null);
      setSelectedVendorId(null);
      setAttachedFiles([]);
      catalogCommittedRef.current = null;
      onClose?.();
      setCardExiting(false);
    }, 320);
  };

  const handleMarkupChange = (val: string) => {
    const clean = val.replace(/%/g, "").trim();
    if (clean === "" || /^\d*\.?\d*$/.test(clean)) {
      setMarkupPct(clean ? `${clean}%` : "");
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    const title = itemNumber.trim();
    if (!title) {
      toast.error(
        usesListPickLayout || isTemporaryMode ? "Item Name is required." : "Item Number is required."
      );
      return;
    }

    if (isTemporaryMode) {
      try {
        const results = await quotationService.searchItems(title, true, false);
        const exists = (results || []).some((it) => catalogNameMatches(it, title));
        setTempNameExists(exists);
        if (exists) {
          toast.error("This item already exists.");
          return;
        }
      } catch {
        /* allow create if uniqueness check fails transiently */
      }
    }

    if (usesListPickLayout && !isEditing && !selectedCatalogId) {
      toast.error("Select an item from the catalog list.");
      return;
    }

    if (usesListPickLayout && !isEditing) {
      const qtyCheck = parseInt(quantity, 10);
      if (isSubconMode && !selectedVendorId) {
        toast.error("Vendor is required.");
        return;
      }
      if (!leadTime.trim()) {
        toast.error("Lead Time is required.");
        return;
      }
      if (!isCatalog && (!unitPrice || unitPrice <= 0)) {
        toast.error(
          isSubconMode ? "Cost must be greater than zero." : "Unit Price must be greater than zero."
        );
        return;
      }
      if (!Number.isFinite(qtyCheck) || qtyCheck < 1) {
        toast.error("Qty must be at least 1.");
        return;
      }
      if (freeIssue && !freeIssueEta.trim()) {
        toast.error("Material ETA is required when Free Issue is enabled.");
        return;
      }
    }

    if ((isManualMode || isTemporaryMode) && unitPrice <= 0) {
      toast.error("Unit Price must be greater than zero.");
      return;
    }

    if (isManualMode && attachedFiles.length === 0) {
      setAttachmentError(true);
      toast.error("File attachment is required for manual items. Please attach a supporting document.");
      return;
    }

    const qty = Math.max(1, parseInt(quantity, 10) || 1);
    const parsedMarkup = parseFloat(markupPct.replace(/%/g, "")) || 0;

    setSaving(true);
    try {
      const isSubcon = mode === "subcontract" || itemOrigin.toLowerCase() === "subcontract";
      const isTemp = mode === "temporary";
      const isMan = mode === "manual";
      const isCat = isCatalog;

      const pricingMode: QuotationLineItem["pricingMode"] = isSubcon
        ? "subcon"
        : isTemp
          ? "temporary"
          : isCat
            ? "calculator"
            : "manual";

      let calculatorFields: Partial<QuotationLineItem> = {};
      let basePrice = unitPrice || 0;

      if (isCat && selectedCatalogId) {
        try {
          const effectiveFreeIssue =
            freeIssue && (bomComponents.length === 0 || selectedFreeIssueComponents.length > 0);
          const cost = await quotationService.getItemCost(selectedCatalogId, qty, {
            freeIssue: effectiveFreeIssue,
            freeIssueComponents:
              effectiveFreeIssue && selectedFreeIssueComponents.length > 0
                ? selectedFreeIssueComponents
                : undefined,
            useMaterialFormulaPricing,
          });
          const priced = lineFieldsFromItemCost(cost, qty, 0);
          basePrice = Number(priced.price) || 0;
          calculatorFields = {
            ...priced,
            hasBom: Boolean(cost.hasBom),
            hasRouting: Boolean(cost.hasRouting),
            bomComponents: cost.bomComponents,
            routingOperations: cost.routingOperations,
          };
          setUnitPrice(basePrice);
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Cost calculation failed.");
          return;
        }
        if (basePrice <= 0) {
          toast.error(
            `Calculated cost is ${getCurrencySymbol(currencyCode)}0.00. Set component unit prices and/or routing rates on the item, then try again.`
          );
          return;
        }
      }

      const total = basePrice * qty * (1 + parsedMarkup / 100);

      if (initialItem && onUpdateItem) {
        onUpdateItem(initialItem.key, {
          item_title: title,
          item_subtitle: itemDescription.trim(),
          itemId: isTemp ? null : isCat || isMan || isSubcon ? selectedCatalogId : null,
          quantity: qty,
          price: basePrice,
          total: Math.round(total * 100) / 100,
          pricingMode,
          is_subcontracted: isSubcon,
          isManual: isMan && !isTemp,
          isTemporary: isTemp,
          hasBom: isTemp ? false : isCat ? Boolean(calculatorFields.hasBom) : initialItem.hasBom,
          hasRouting: isTemp ? false : isCat ? Boolean(calculatorFields.hasRouting) : initialItem.hasRouting,
          bomComponents: isCat ? calculatorFields.bomComponents : initialItem.bomComponents,
          routingOperations: isCat ? calculatorFields.routingOperations : initialItem.routingOperations,
          vendor_id: isSubcon ? selectedVendorId : null,
          vendor_name: isSubcon && selectedVendor ? getVendorDisplayName(selectedVendor) : null,
          markup_pct: parsedMarkup >= 0 ? parsedMarkup : 0,
          documents: attachedFiles,
          subcontract_document: isTemp
            ? null
            : isSubcon
              ? attachedFiles[0]?.path || null
              : initialItem.subcontract_document ?? null,
          lead_time: leadTime || null,
          leadTime: leadTime || null,
          free_issue: freeIssue,
          free_issue_eta: freeIssue ? freeIssueEta || null : null,
          free_issue_components:
            freeIssue && bomComponents.length > 0
              ? JSON.stringify(selectedFreeIssueComponents)
              : null,
          temp_bom: isTemp ? null : initialItem.temp_bom,
          setupCost: isTemp ? null : isCat ? calculatorFields.setupCost ?? null : initialItem.setupCost,
          firstOffCost: isTemp ? null : isCat ? calculatorFields.firstOffCost ?? null : initialItem.firstOffCost,
          unitBomCost: isTemp ? null : isCat ? calculatorFields.unitBomCost ?? null : initialItem.unitBomCost,
          unitRuntimeCost: isTemp
            ? null
            : isCat
              ? calculatorFields.unitRuntimeCost ?? null
              : initialItem.unitRuntimeCost,
          item: {
            ...(initialItem.item || {}),
            revision: initialRevision.trim() || undefined,
            unit_of_measure: unitOfMeasure.trim() || "EA",
            inventory_category: unitType.trim() || undefined,
            lot_tracked: lotTracked,
            status: isTemp ? "Draft" : (initialItem.item?.status || "Active"),
          },
        });
        toast.success(`"${title}" updated.`);
        onClose?.();
        return;
      }

      const newLine: QuotationLineItem = {
        key: Math.random().toString(36).slice(2, 10),
        item_title: title,
        item_subtitle: itemDescription.trim(),
        itemId: isTemp ? null : isCat || isMan || isSubcon ? selectedCatalogId : null,
        quantity: qty,
        price: basePrice,
        total: Math.round(total * 100) / 100,
        pricingMode,
        is_subcontracted: isSubcon,
        isManual: isMan && !isTemp,
        isTemporary: isTemp,
        hasBom: isCat ? Boolean(calculatorFields.hasBom) : false,
        hasRouting: isCat ? Boolean(calculatorFields.hasRouting) : false,
        bomComponents: isCat ? calculatorFields.bomComponents : undefined,
        routingOperations: isCat ? calculatorFields.routingOperations : undefined,
        vendor_id: isSubcon ? selectedVendorId : null,
        vendor_name:
          isSubcon && selectedVendor
            ? getVendorDisplayName(selectedVendor)
            : initialItem?.vendor_name ?? null,
        markup_pct: parsedMarkup >= 0 ? parsedMarkup : 0,
        documents: attachedFiles,
        subcontract_document: isTemp ? null : isSubcon ? attachedFiles[0]?.path || null : null,
        notes: null,
        item_notes: null,
        isWon: quotationStatus.toLowerCase() === "partially won" ? false : true,
        lead_time: leadTime || null,
        leadTime: leadTime || null,
        free_issue: freeIssue,
        free_issue_eta: freeIssue ? freeIssueEta || null : null,
        free_issue_components:
          freeIssue && bomComponents.length > 0
            ? JSON.stringify(selectedFreeIssueComponents)
            : null,
        temp_bom: null,
        setupCost: isCat ? calculatorFields.setupCost ?? null : null,
        firstOffCost: isCat ? calculatorFields.firstOffCost ?? null : null,
        unitBomCost: isCat ? calculatorFields.unitBomCost ?? null : null,
        unitRuntimeCost: isCat ? calculatorFields.unitRuntimeCost ?? null : null,
        item: {
          revision: initialRevision.trim() || undefined,
          unit_of_measure: unitOfMeasure.trim() || "EA",
          inventory_category: unitType.trim() || undefined,
          lot_tracked: lotTracked,
          status: isTemp ? "Draft" : "Active",
        },
      };

      if (usesListPickLayout && !isEditing) {
        finishCatalogAdd(newLine);
        return;
      }

      onAddItem(newLine);
      toast.success(
        isPurchaseOrderLine
          ? `"${title}" added to purchase order.`
          : isSalesOrderLine
            ? `"${title}" added to sales order.`
            : `"${title}" added to quotation.`
      );

      setItemNumber("");
      setItemDescription("");
      setMarkupPct("0.00%");
      setQuantity("1");
      setInitialRevision("");
      setUnitType("");
      setUnitOfMeasure("EA");
      setUnitPrice(0);
      setLeadTime("");
      setSelectedCatalogId(null);
      setAttachedFiles([]);
      setTempNameExists(false);
      setCheckingTempName(false);
      catalogCommittedRef.current = null;
      onClose?.();
    } catch (err: any) {
      toast.error(err?.message || "Failed to add item.");
    } finally {
      setSaving(false);
    }
  };

  const addDisabled =
    saving ||
    uploading ||
    costLoading ||
    cardExiting ||
    (usesListPickLayout && !isEditing && !listPickCanAdd) ||
    (isTemporaryMode &&
      (!itemNumber.trim() || tempNameExists || checkingTempName || unitPrice <= 0));

  return (
    <div
      className={`q-quotation-card q-catalog-item-card ${cardExiting ? "q-catalog-item-card--exit" : ""
        }${isTemporaryMode ? " q-catalog-item-card--temporary" : ""}`}
    >
      {/* Red Header Bar */}
      <div className="q-cat-header bg-[#8B0000] px-4 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between text-white gap-2 sm:gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="q-cat-icon"
            aria-hidden
            onMouseEnter={() => headerIconRef.current?.startAnimation()}
            onMouseLeave={() => headerIconRef.current?.stopAnimation()}
          >
            {isCatalog ? (
              <LayoutListIcon ref={headerIconRef} size={18} />
            ) : mode === "subcontract" ? (
              <HandshakeIcon ref={headerIconRef} size={18} />
            ) : mode === "temporary" ? (
              <ClockIcon ref={headerIconRef} size={18} />
            ) : (
              <NotebookPenIcon ref={headerIconRef} size={18} />
            )}
          </span>
          <h2 className="q-card-title text-sm font-bold tracking-tight truncate">{headerTitle}</h2>
          {isTemporaryMode ? (
            <span className="q-temp-item-header-tag shrink-0" title="Temporary Item">
              Temporary Item
            </span>
          ) : null}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="q-cat-close p-1 rounded hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Card Body */}
      <div className="q-cat-body p-3.5 sm:p-5 flex flex-col gap-[9px]">
        {/* Item Name (temporary) / Item Number or catalog Item Name */}
        {usesListPickLayout && !isTemporaryMode ? (
          <CatalogItemSearchField
            itemName={itemNumber}
            selectedId={selectedCatalogId}
            currencyCode={currencyCode}
            quantity={Number.isFinite(parsedQty) && parsedQty >= 1 ? parsedQty : 1}
            useMaterialFormulaPricing={useMaterialFormulaPricing}
            emptyHint={
              isCatalog
                ? "No matching items found. Select an item from the list."
                : isSubconMode
                  ? "No matching items found. Select a catalog item to subcontract."
                  : undefined
            }
            onSelect={handleSelectCatalogItem}
          />
        ) : (
        <div
          ref={catalogSearchRef}
          className={`q-field-box relative ${getQuotationFieldFillClass(itemNumber)} ${showCatalogDropdown && usesListPickLayout ? "q-field-box--open" : ""
            }${tempNameExists ? " q-field-box--error" : ""}`}
          onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
        >
          <label className="q-field-label" htmlFor="q-manual-item-name">
            {usesListPickLayout || isTemporaryMode ? "Item Name" : "Item Number"}{" "}
            <span className="text-red-500">*</span>
          </label>
          <input
            id="q-manual-item-name"
            type="text"
            value={itemNumber}
            onChange={(e) => handleSearchCatalog(e.target.value)}
            onFocus={openCatalogDropdown}
            onClick={openCatalogDropdown}
            onBlur={() => {
              if (isTemporaryMode) {
                void validateTemporaryItemName(itemNumber);
                return;
              }
              if (!usesListPickLayout) return;
              window.setTimeout(() => handleCatalogDropdownClose(), 150);
            }}
            className="w-full q-field-input bg-transparent outline-none pr-6"
            autoComplete="off"
            aria-invalid={tempNameExists}
            aria-describedby={tempNameExists ? "q-temp-item-name-error" : undefined}
          />
          {usesListPickLayout && (
            <Search
              data-q-field-affordance
              className="q-field-search cursor-pointer"
              strokeWidth={2}
              onClick={() => handleSearchCatalog(itemNumber)}
            />
          )}

          {/* Autocomplete Dropdown when searching catalog — never for temporary */}
          <QuotationAnchoredMenu
            anchorRef={catalogSearchRef}
            isOpen={showCatalogDropdown && usesListPickLayout && !isTemporaryMode}
            onClose={handleCatalogDropdownClose}
            className="q-catalog-search-menu"
            minPanelWidth={470}
            maxPanelWidth={470}
            maxHeight={224}
          >
            {searchingCatalog ? (
              <div className="q-anchored-menu__state flex items-center justify-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8B0000]" />
                <span>Searching items...</span>
              </div>
            ) : catalogSearchResults.length > 0 ? (
              <div className="q-catalog-search-menu__list" role="presentation">
                {catalogSearchResults.map((it) => (
                  <CatalogSearchResultRow
                    key={it.id}
                    item={it}
                    currencyCode={currencyCode}
                    quantity={Number.isFinite(parsedQty) && parsedQty >= 1 ? parsedQty : 1}
                    useMaterialFormulaPricing={useMaterialFormulaPricing}
                    onSelect={handleSelectCatalogItem}
                  />
                ))}
              </div>
            ) : (
              <div className="q-anchored-menu__state">
                {isCatalog
                  ? "No matching items found. Select an item from the list."
                  : isSubconMode
                    ? "No matching items found. Select a catalog item to subcontract."
                    : itemNumber.trim()
                      ? "No matching items found. (You can type freely to create a new item)"
                      : "No items found."}
              </div>
            )}
          </QuotationAnchoredMenu>
        </div>
        )}
        {isTemporaryMode && tempNameExists ? (
          <p id="q-temp-item-name-error" className="q-temp-item-name-error" role="alert">
            This item already exists.
          </p>
        ) : null}

        {!usesListPickLayout ? (
          <div
            className={`q-field-box q-field-box--multiline relative ${getQuotationFieldFillClass(itemDescription)}`}
            onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
          >
            <label className="q-field-label" htmlFor="q-manual-item-description">
              Item Description
            </label>
            <textarea
              id="q-manual-item-description"
              rows={2}
              value={itemDescription}
              onChange={(e) => setItemDescription(e.target.value)}
              className="w-full q-field-input bg-transparent outline-none resize-none pr-6"
            />
          </div>
        ) : null}

        {/* Row 1: Unit Price | Markup (%) */}
        <div className="q-cat-grid grid grid-cols-1 sm:grid-cols-2 gap-[9px]">
          <div
            className={`q-field-box relative ${getQuotationFieldFillClass(String(unitPrice || ""))} ${isCatalog ? "q-field-box--readonly bg-gray-50/70" : ""
              }`}
            onClick={(e) => {
              if (!isCatalog) focusQuotationFieldControl(e.currentTarget, e.target);
            }}
          >
            <label className="q-field-label" htmlFor="q-manual-unit-price">
              {isSubconMode ? "Cost" : "Unit Price"}{" "}
              <span className="text-red-500">*</span>
              {isCatalog && (
                <span className="text-[10px] text-gray-400 font-normal ml-1.5">
                  {costLoading ? "(Calculating…)" : "(BOM + routing)"}
                </span>
              )}
            </label>
            <div className="flex items-center gap-1">
              <span className="q-field-currency">{getCurrencySymbol(currencyCode)}</span>
              {isCatalog ? (
                <span className="w-full q-field-input">
                  {costLoading ? "…" : Number(unitPrice || 0).toFixed(2)}
                </span>
              ) : (
                <input
                  id="q-manual-unit-price"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={unitPrice || ""}
                  onChange={(e) => setUnitPrice(parseFloat(e.target.value) || 0)}
                  className="w-full q-field-input bg-transparent outline-none"
                />
              )}
            </div>
          </div>

          <div
            className={`q-field-box relative ${getQuotationFieldFillClass(markupPct)}`}
            onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
          >
            <label className="q-field-label" htmlFor="q-manual-markup">
              Markup (%)
            </label>
            <input
              id="q-manual-markup"
              type="text"
              value={markupPct}
              onChange={(e) => handleMarkupChange(e.target.value)}
              className="w-full q-field-input bg-transparent outline-none"
            />
          </div>
        </div>

        {usesListPickLayout ? (
          <>
            <div className="q-cat-grid grid grid-cols-1 sm:grid-cols-2 gap-[9px]">
              <div
                className={`q-field-box relative ${getQuotationFieldFillClass(quantity)}`}
                onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
              >
                <label className="q-field-label" htmlFor="q-manual-qty">
                  Qty
                </label>
                <input
                  id="q-manual-qty"
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full q-field-input bg-transparent outline-none"
                />
              </div>

              <QuotationFieldSelect
                label={
                  <>
                    Lead Time <span className="text-red-500">*</span>
                  </>
                }
                value={leadTime}
                options={LEAD_TIME_OPTIONS.map((opt) => ({ value: opt, label: opt }))}
                onChange={setLeadTime}
              />
            </div>

            <div className="q-cat-grid grid grid-cols-1 sm:grid-cols-2 gap-[9px]">
              {isSubconMode ? (
                <div
                  className={`q-field-box q-field-box--readonly relative ${getQuotationFieldFillClass("Sub Con")}`}
                >
                  <span className="q-field-label">Item Type</span>
                  <span className="w-full q-field-input block">Sub Con</span>
                </div>
              ) : (
                <div
                  className={`q-field-box q-field-box--readonly relative ${getQuotationFieldFillClass(itemOrigin)}`}
                >
                  <span className="q-field-label">Item Origin</span>
                  <span className="w-full q-field-input block">{itemOrigin || "—"}</span>
                </div>
              )}

              <div
                className={`q-field-box q-field-box--readonly relative ${getQuotationFieldFillClass(unitOfMeasure)}`}
              >
                <span className="q-field-label">UOM</span>
                <span className="w-full q-field-input block">{unitOfMeasure || "—"}</span>
              </div>
            </div>

            {!isSubconMode ? (
              <div
                className={`q-field-box q-field-box--readonly relative ${getQuotationFieldFillClass(unitType)}`}
              >
                <span className="q-field-label">Item Type</span>
                <span className="w-full q-field-input block">{unitType || "—"}</span>
              </div>
            ) : null}

            <div className="q-cat-grid grid grid-cols-1 sm:grid-cols-2 gap-[9px] q-material-estimate-row">
              <div
                className={`q-field-box q-field-box--checkbox q-field-box--free-issue relative min-w-0 ${getQuotationFieldFillClass(
                  freeIssue ? "yes" : ""
                )}`}
              >
                <label className="q-free-issue-label flex items-center gap-2 cursor-pointer w-full">
                  <input
                    type="checkbox"
                    checked={freeIssue}
                    onChange={async (e) => {
                      const checked = e.target.checked;
                      setFreeIssue(checked);
                      if (!checked) {
                        setFreeIssueEta("");
                      } else {
                        const catId = selectedCatalogId ?? initialItem?.itemId;
                        if (catId) {
                          try {
                            const comps = await bomService.explodeBom(catId, 1);
                            const list = comps || [];
                            setBomComponents(list);
                            if (list.length > 0 && selectedFreeIssueComponents.length === 0) {
                              const allIds = list.map((c: any) => c.componentItemId);
                              setSelectedFreeIssueComponents(allIds);
                              if (isCatalog && Number.isFinite(parsedQty) && parsedQty >= 1) {
                                void refreshCatalogUnitCost(catId, parsedQty, true, allIds);
                              }
                            }
                          } catch {
                            setBomComponents([]);
                          }
                        }
                      }
                    }}
                    className="q-free-issue-checkbox rounded border-gray-300 text-[#a00000] focus:ring-[#a00000]"
                  />
                  <span className="q-field-label mb-0">Free Issue Material</span>
                </label>
              </div>

              <MaterialEtaDateField
                id="q-manual-free-issue-eta"
                value={freeIssueEta}
                onChange={setFreeIssueEta}
                enabled={freeIssue}
              />
            </div>

            {freeIssue && bomComponents.length > 0 && (
              <div className="mt-2.5">
                <FreeIssueBomSelector
                  components={bomComponents}
                  selectedIds={selectedFreeIssueComponents}
                  onChange={(nextIds) => {
                    setSelectedFreeIssueComponents(nextIds);
                    const catId = selectedCatalogId ?? initialItem?.itemId;
                    if (isCatalog && catId && Number.isFinite(parsedQty) && parsedQty >= 1) {
                      void refreshCatalogUnitCost(catId, parsedQty, true, nextIds);
                    }
                  }}
                />
              </div>
            )}
          </>
        ) : (
          <>
            <div className="q-cat-grid grid grid-cols-1 sm:grid-cols-2 gap-[9px]">
              <div
                className={`q-field-box relative ${getQuotationFieldFillClass(quantity)}`}
                onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
              >
                <label className="q-field-label" htmlFor="q-manual-quantity">
                  Quantity
                </label>
                <input
                  id="q-manual-quantity"
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full q-field-input bg-transparent outline-none"
                />
              </div>

              <div
                className={`q-field-box relative ${getQuotationFieldFillClass(initialRevision)}`}
                onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
              >
                <label className="q-field-label" htmlFor="q-manual-revision">
                  Initial Revision (Optional)
                </label>
                <input
                  id="q-manual-revision"
                  type="text"
                  value={initialRevision}
                  onChange={(e) => setInitialRevision(e.target.value)}
                  className="w-full q-field-input bg-transparent outline-none"
                />
              </div>
            </div>

            <div className="q-cat-grid grid grid-cols-1 sm:grid-cols-2 gap-[9px]">
              <QuotationFieldSelect
                label="Item Origin"
                value={itemOrigin}
                options={["Make", "Buy", "Subcontract", "Free Issue"].map((opt) => ({
                  value: opt,
                  label: opt,
                }))}
                onChange={setItemOrigin}
              />

              <div
                className={`q-field-box relative ${getQuotationFieldFillClass(unitOfMeasure)}`}
                onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
              >
                <label className="q-field-label" htmlFor="q-manual-uom">
                  Unit of Measure
                </label>
                <input
                  id="q-manual-uom"
                  type="text"
                  value={unitOfMeasure}
                  onChange={(e) => setUnitOfMeasure(e.target.value)}
                  className="w-full q-field-input bg-transparent outline-none"
                />
              </div>
            </div>

            <div className="q-cat-grid grid grid-cols-1 sm:grid-cols-2 gap-[9px]">
              <div
                className={`q-field-box relative ${getQuotationFieldFillClass(unitType)}`}
                onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
              >
                <label className="q-field-label" htmlFor="q-manual-unit-type">
                  Unit Type
                </label>
                <input
                  id="q-manual-unit-type"
                  type="text"
                  value={unitType}
                  onChange={(e) => setUnitType(e.target.value)}
                  className="w-full q-field-input bg-transparent outline-none"
                />
              </div>

              <QuotationFieldSelect
                label="Lead Time"
                value={leadTime}
                options={LEAD_TIME_OPTIONS.map((opt) => ({ value: opt, label: opt }))}
                onChange={setLeadTime}
              />
            </div>
          </>
        )}

        {isSubconMode ? (
          <SubcontractVendorSummary
            vendor={selectedVendor}
            vendors={allVendors}
            vendorId={selectedVendorId}
            onVendorChange={(id) => setSelectedVendorId(id ?? null)}
          />
        ) : null}

        <div className="pt-1">
          {isManualMode && (
            <div
              className={`mb-2.5 p-3 rounded-xl border text-xs flex items-start gap-2.5 transition-colors ${
                attachedFiles.length === 0
                  ? "bg-amber-50/90 border-amber-300 text-amber-950 shadow-xs"
                  : "bg-emerald-50 border-emerald-200 text-emerald-900"
              }`}
            >
              {attachedFiles.length === 0 ? (
                <>
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-bold text-amber-900">File attachment required</p>
                    <p className="text-amber-800 leading-relaxed">
                      A supporting document (drawing, specification, or PDF) is required when adding a manual item.
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-emerald-900">
                      {attachedFiles.length} file{attachedFiles.length === 1 ? "" : "s"} attached
                    </span>
                    <span className="text-emerald-700 ml-1.5">— supporting document verified.</span>
                  </div>
                </>
              )}
            </div>
          )}
          <QuotationItemAttachmentsField
            files={attachedFiles}
            uploading={uploading}
            uploadProgress={uploadProgress}
            onUpload={handleFileUpload}
            onRemove={handleRemoveFile}
            optional={isTemporaryMode}
            required={isManualMode}
            hasError={attachmentError && attachedFiles.length === 0}
            errorMessage={attachmentError && attachedFiles.length === 0 ? "A file attachment is required for manual items." : undefined}
          />
        </div>

        {/* Add / Update button */}
        <div className="pt-2 flex justify-end">
          <button
            type="button"
            onClick={() => handleSubmit()}
            disabled={addDisabled}
            className={`q-cat-submit w-full py-2.5 text-xs font-semibold text-white rounded-lg transition-colors flex items-center justify-center gap-1.5 shadow-2xs ${addDisabled
              ? "q-catalog-add-btn--disabled bg-[#8B0000] cursor-not-allowed"
              : "bg-[#8B0000] hover:bg-[#730000] cursor-pointer"
              }`}
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            <span>{addButtonLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
