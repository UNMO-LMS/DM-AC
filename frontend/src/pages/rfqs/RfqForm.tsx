import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Wrench,
  Package,
  Search,
  Mail,
  Users,
  FileText,
  Send,
  X,
  ArrowLeft,
  ArrowRight,
  Plus,
  Minus,
  Paperclip,
  History,
  CheckCircle2,
  Inbox,
  Tags,
} from "lucide-react";
import { normalizeRfqStatus } from "../../types/rfq.types";
import { VendorAvatar } from "../../components/shared/VendorAvatar";
import { RfqStatusPill } from "../../components/rfqs/RfqStatusPill";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { UnsavedChangesGuard } from "../../components/ui/UnsavedChangesGuard";
import { FormHeroShell } from "../../components/forms/FormHeroShell";
import { FormSection } from "../../components/forms/FormSection";
import { RfqItemDrawingsPanel } from "../../components/rfqs/RfqItemDrawingsPanel";
import {
  collectRfqShareFiles,
  drawingsFromCatalogItem,
  parseRfqItemAttachments,
  rfqItemDetailDefaults,
  rfqItemFiles,
  type RfqItem,
  type RfqShareFile,
} from "../../components/rfqs/rfqItemModel";
import { LEAD_TIME_OPTIONS } from "../quotations/QuotationItemsCanvas";
import { itemService } from "../../api/itemService";
import { vendorService } from "../../api/vendorService";
import { api } from "../../lib/api";
import type { CatalogItem } from "../../types/item.types";
import type { Vendor } from "../../types/vendor.types";
import { AttachmentPreview } from "../../components/shared/AttachmentPreview";
import {
  catalogItemDescriptionLine,
  getItemPreviewSource,
  itemDetailHref,
} from "../../lib/itemDetailUtils";

function vendorSpecialityLabel(speciality?: string | null): string | null {
  const value = (speciality || "").trim();
  if (!value) return null;
  if (/^(none|n\/a|na|-|—)$/i.test(value)) return null;
  return value;
}

function vendorHasTags(vendor: Vendor): boolean {
  if ((vendor.vendorTags?.length ?? 0) > 0) return true;
  return vendorTagLabels(vendor).length > 0;
}

function normalizeVendorTagKey(label: string): string {
  return label.trim().toLowerCase();
}

function vendorTagLabels(vendor: Vendor): string[] {
  const labels: string[] = [];
  const seen = new Set<string>();
  for (const t of vendor.vendorTags ?? []) {
    const key = normalizeVendorTagKey(t.label);
    if (key && !seen.has(key)) {
      seen.add(key);
      labels.push(t.label);
    }
  }
  const legacy = (vendor.tags || "").trim();
  if (legacy) {
    for (const part of legacy.split(/[,;]+/).map((s) => s.trim()).filter(Boolean)) {
      const key = normalizeVendorTagKey(part);
      if (!seen.has(key)) {
        seen.add(key);
        labels.push(part);
      }
    }
  }
  return labels;
}

function vendorMatchesFilterTags(vendor: Vendor, filterTags: string[]): boolean {
  if (filterTags.length === 0) return true;
  const vendorKeys = new Set(vendorTagLabels(vendor).map(normalizeVendorTagKey));
  return filterTags.every((tag) => vendorKeys.has(normalizeVendorTagKey(tag)));
}

function collectAllVendorTagLabels(vendors: Vendor[]): string[] {
  const byKey = new Map<string, string>();
  for (const vendor of vendors) {
    for (const label of vendorTagLabels(vendor)) {
      const key = normalizeVendorTagKey(label);
      if (!byKey.has(key)) byKey.set(key, label);
    }
  }
  return Array.from(byKey.values()).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

function VendorTagPills({ vendor, className = "" }: { vendor: Vendor; className?: string }) {
  const labels = vendorTagLabels(vendor);
  if (labels.length === 0) return null;
  return (
    <div className={`flex flex-wrap gap-1 ${className}`}>
      {labels.map((label) => (
        <span
          key={normalizeVendorTagKey(label)}
          className="inline-flex items-center px-2 py-0.5 bg-gray-100 text-gray-700 border border-gray-200 rounded-md text-[11px] font-semibold"
        >
          {label}
        </span>
      ))}
    </div>
  );
}

function catalogLeadTimeDays(item: CatalogItem): number | null {
  const days = Number(item.lead_time_days);
  if (!Number.isFinite(days) || days <= 0) return null;
  return days;
}

function catalogLeadTimeFromDays(days: number): string {
  if (days <= 14) return "1-2 weeks";
  if (days <= 28) return "3-4 weeks";
  if (days <= 42) return "4-6 weeks";
  if (days <= 56) return "6-8 weeks";
  if (days <= 70) return "8-10 weeks";
  if (days <= 84) return "10-12 weeks";
  return `${days} days`;
}

function defaultCatalogLeadTime(item: CatalogItem): string {
  const days = catalogLeadTimeDays(item);
  if (!days) return "";
  return catalogLeadTimeFromDays(days);
}

function parseRfqItemLeadTime(raw: Record<string, unknown>): string {
  const direct = String(raw.leadTime ?? raw.lead_time ?? "").trim();
  if (direct) return direct;
  const days = Number(raw.leadTimeDays ?? raw.lead_time_days);
  if (Number.isFinite(days) && days > 0) return catalogLeadTimeFromDays(days);
  return "";
}

function catalogDefaultUnitPrice(item: CatalogItem): number {
  const def = Number(item.default_unit_price);
  const per = Number(item.perUnitPrice);
  const primary = Number((item as CatalogItem & { primaryVendorPrice?: number }).primaryVendorPrice);
  if (Number.isFinite(def) && def > 0) return def;
  if (Number.isFinite(per) && per > 0) return per;
  if (Number.isFinite(primary) && primary > 0) return primary;
  if (Number.isFinite(def)) return def;
  if (Number.isFinite(per)) return per;
  return 0;
}

/** RFQ target unit price — unset and zero are both omitted from emails. */
function rfqTargetPriceFromRaw(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

/** Lead time for RFQ email — empty / zero-like values are omitted entirely. */
function rfqLeadTimeForEmail(raw: unknown): string | null {
  const lead = String(raw ?? "").trim();
  if (!lead) return null;
  if (lead === "—" || lead === "-" || lead.toLowerCase() === "n/a") return null;
  if (/^0+(\.0+)?(\s*(-|–|—)?\s*0+(\.0+)?)?(\s*(days?|weeks?|wks?))?$/i.test(lead)) {
    return null;
  }
  return lead;
}

function catalogSuggestedTargetPrice(item: CatalogItem): number | null {
  return rfqTargetPriceFromRaw(catalogDefaultUnitPrice(item));
}

function rfqLineTotal(qty: number, targetPrice: number | null): number | null {
  if (targetPrice == null) return null;
  return qty * targetPrice;
}

function formatRfqMoney(amount: number | null): string {
  if (amount == null) return "—";
  return `£${amount.toFixed(2)}`;
}

export const RfqForm: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);
  const [isDirty, setIsDirty] = useState(false);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [submitState, setSubmitState] = useState<'idle' | 'confirm' | 'sending' | 'success'>('idle');
  const [submitIntent, setSubmitIntent] = useState<"send" | "save" | "resend">("send");

  // Wizard state
  const [currentStep, setCurrentStep] = useState(1);

  // Form State
  const [scope, setScope] = useState<"item" | "inventory">("item");
  const [rfqNumber, setRfqNumber] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [internalNotes, setInternalNotes] = useState("");
  const [legacyAttachments, setLegacyAttachments] = useState<RfqShareFile[]>([]);
  const [selectedAttachments, setSelectedAttachments] = useState<string[]>([]);
  const dismissedAttachmentPaths = useRef<Set<string>>(new Set());

  // Items State
  const [allCatalogItems, setAllCatalogItems] = useState<CatalogItem[]>([]);
  const [itemSearch, setItemSearch] = useState("");
  const [selectedItems, setSelectedItems] = useState<RfqItem[]>([]);
  const [itemPage, setItemPage] = useState(1);
  const shareableFiles = useMemo(
    () => collectRfqShareFiles(selectedItems, legacyAttachments),
    [selectedItems, legacyAttachments]
  );
  const shareableKey = shareableFiles.map((file) => file.path).join("\n");

  useEffect(() => {
    const paths = shareableKey ? shareableKey.split("\n") : [];
    const pathSet = new Set(paths);
    setSelectedAttachments((prev) => {
      const valid = prev.filter((path) => pathSet.has(path));
      const added = paths.filter((path) => !prev.includes(path) && !dismissedAttachmentPaths.current.has(path));
      if (added.length === 0 && valid.length === prev.length) return prev;
      return [...valid, ...added];
    });
  }, [shareableKey]);

  // Vendors State
  const [allVendors, setAllVendors] = useState<Vendor[]>([]);
  const [vendorSearch, setVendorSearch] = useState("");
  const [vendorFilterTags, setVendorFilterTags] = useState<string[]>([]);
  const [vendorTagDraft, setVendorTagDraft] = useState("");
  const [vendorTagSuggestOpen, setVendorTagSuggestOpen] = useState(false);
  const vendorTagFilterRef = useRef<HTMLDivElement>(null);
  const [selectedVendors, setSelectedVendors] = useState<Vendor[]>([]);
  const [vendorPage, setVendorPage] = useState(1);

  const allKnownVendorTags = useMemo(() => collectAllVendorTagLabels(allVendors), [allVendors]);

  const vendorTagSuggestions = useMemo(() => {
    const active = new Set(vendorFilterTags.map(normalizeVendorTagKey));
    const q = vendorTagDraft.trim().toLowerCase();
    const pool = allKnownVendorTags.filter((t) => !active.has(normalizeVendorTagKey(t)));
    if (!q) return pool.slice(0, 12);
    return pool.filter((t) => t.toLowerCase().includes(q)).slice(0, 12);
  }, [allKnownVendorTags, vendorFilterTags, vendorTagDraft]);

  const addVendorFilterTag = (raw: string) => {
    const label = raw.trim().replace(/,/g, "");
    if (!label) return;
    if (vendorFilterTags.some((t) => normalizeVendorTagKey(t) === normalizeVendorTagKey(label))) return;
    setVendorFilterTags((prev) => [...prev, label]);
    setVendorTagDraft("");
    setVendorTagSuggestOpen(true);
  };

  const removeVendorFilterTag = (index: number) => {
    setVendorFilterTags((prev) => prev.filter((_, i) => i !== index));
  };

  useEffect(() => {
    const onDocMouseDown = (e: MouseEvent) => {
      if (!vendorTagFilterRef.current?.contains(e.target as Node)) {
        setVendorTagSuggestOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, []);

  // Email State
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [rfqRecordStatus, setRfqRecordStatus] = useState<string>("draft");
  const [sentAtLabel, setSentAtLabel] = useState<string | null>(null);
  const [emailDispatchLog, setEmailDispatchLog] = useState<
    { id: number; action: string; summary: string | null; updatedAt: string; updatedBy: string | null }[]
  >([]);

  const loadEmailDispatchHistory = async () => {
    if (!id) return;
    try {
      const res = await api.get(`/api/record-history/rfq/${id}?limit=40`);
      const history = res.data?.history || [];
      setEmailDispatchLog(
        history.filter((h: { action?: string }) =>
          ["email_sent", "email_resent"].includes(String(h.action || "").toLowerCase())
        )
      );
    } catch {
      /* non-blocking */
    }
  };

  const isHistoricView =
    isEdit &&
    ["sent", "answered", "closed"].includes(normalizeRfqStatus(rfqRecordStatus));

  // Automatically update email subject and body when items/rfqNumber change (draft wizard only)
  useEffect(() => {
    if (isHistoricView) return;
    setEmailSubject(`RFQ-${rfqNumber || "Pending"}`);

    let body = `Dear Supplier,\n\nPlease find below our Request for Quotation (${rfqNumber || "Pending"}). We would appreciate receiving your best pricing, lead times, and terms for the following components:\n\n`;

    selectedItems.forEach(item => {
      body += `- ${item.itemName}\n`;
      body += `  Description: Requesting quotation for ${item.qty} units.\n`;
      const price = rfqTargetPriceFromRaw(item.targetPrice);
      if (price != null) {
        body += `  Target Price: £${price.toFixed(2)}\n`;
      }
      const lead = rfqLeadTimeForEmail(item.leadTime);
      if (lead) {
        body += `  Target Lead Time: ${lead}\n`;
      }
      body += `\n`;
    });

    body += `Requirements:\n`;
    body += `- Please quote Unit Prices and Total cost.\n`;
    body += `- Indicate estimated lead time from order confirmation.\n`;
    body += `- Standard payment terms apply.\n\n`;
    body += `Thank you,\nStrategic Innovations Procurement Team`;

    setEmailBody(body);
  }, [selectedItems, rfqNumber, isHistoricView]);

  // Load Data
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        setInitialLoading(true);
        const [itemsData, vendorsData] = await Promise.all([
          itemService.getAllWithInventory(),
          vendorService.getAllVendors()
        ]);
        if (!cancelled) {
          setAllCatalogItems(itemsData);
          setAllVendors(vendorsData.vendors || []);

          if (isEdit) {
            const rfqRes = await fetch(`/api/purchase-order/rfqs/${id}`);
            if (!rfqRes.ok) throw new Error("Failed to load RFQ details");
            const rfqData = await rfqRes.json();
            if (rfqData.ok && rfqData.rfq) {
              const rfq = rfqData.rfq;
              setRfqNumber(rfq.rfqNumber || "");
              setScope(rfq.scope || "item");
              setInternalNotes(rfq.internalNotes || "");
              setDueDate(rfq.dueDate || "");
              const statusNorm = normalizeRfqStatus(rfq.status);
              setRfqRecordStatus(rfq.status || "draft");
              if (["sent", "answered", "closed"].includes(statusNorm)) {
                setCurrentStep(5);
              }
              if (rfq.updatedAt || rfq.createdAt) {
                setSentAtLabel(
                  new Date(rfq.updatedAt || rfq.createdAt).toLocaleString("en-GB", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                );
              }
              if (rfq.subject) setEmailSubject(rfq.subject);
              if (rfq.message) setEmailBody(rfq.message);

              let loadedItems: RfqItem[] = [];
              // Load items
              try {
                const parsedItems = typeof rfq.items === "string" ? JSON.parse(rfq.items) : rfq.items;
                if (Array.isArray(parsedItems)) {
                  loadedItems = parsedItems.map((it: any) => ({
                    ...it,
                    itemId: Number(it.itemId ?? it.id) || 0,
                    itemName: it.itemName || it.name || `Item ${it.itemId ?? it.id ?? ""}`,
                    category: it.category || "General",
                    targetPrice: rfqTargetPriceFromRaw(it.targetPrice),
                    leadTime: rfqLeadTimeForEmail(parseRfqItemLeadTime(it)) || "",
                    inStock: Number(it.inStock) || 0,
                    qty: Number(it.qty ?? it.quantity) || 1,
                    total: rfqLineTotal(
                      Number(it.qty ?? it.quantity) || 1,
                      rfqTargetPriceFromRaw(it.targetPrice)
                    ),
                    description: it.description != null ? String(it.description) : "",
                    unit: String(it.unit || it.unit_of_measure || ""),
                    material: it.material != null ? String(it.material) : "",
                    specifications: String(it.specifications ?? it.specification ?? it.material_grade_spec ?? "").replace(/^As per drawing$/, ""),
                    itemImage: it.itemImage ? String(it.itemImage) : null,
                    attachments: parseRfqItemAttachments(it),
                    drawing: parseRfqItemAttachments(it)[0] ?? null,
                    itemDocumentsLoaded: Array.isArray(it.attachments) || Boolean(it.itemDocumentsLoaded),
                  }));
                  setSelectedItems(loadedItems);
                }
              } catch (e) { }

              // Files already stored on an item stay with that item. Anything else is a legacy RFQ-wide attachment.
              try {
                const parsedAttachments = typeof rfq.attachments === "string" ? JSON.parse(rfq.attachments) : rfq.attachments;
                if (Array.isArray(parsedAttachments)) {
                  const owned = new Set<string>();
                  for (const item of loadedItems) {
                    for (const file of rfqItemFiles(item)) {
                      if (file.path) owned.add(file.path);
                      if (file.annotatedPath) owned.add(file.annotatedPath);
                    }
                  }
                  setLegacyAttachments(
                    parsedAttachments
                      .map((a: any) => (typeof a === "string" ? { name: a.split("/").pop() || a, path: a } : a))
                      .filter((file: RfqShareFile) => file?.path && !owned.has(file.path))
                  );
                }
              } catch (e) { }

              // Load selected vendors (IDs or embedded vendor snapshots from send)
              try {
                const parsedVendors = typeof rfq.vendors === "string" ? JSON.parse(rfq.vendors) : rfq.vendors;
                if (Array.isArray(parsedVendors) && parsedVendors.length > 0) {
                  const first = parsedVendors[0];
                  if (typeof first === "object" && first !== null && (first.vendorName || first.emailAddress)) {
                    setSelectedVendors(
                      parsedVendors.map((v: any, idx: number) => ({
                        id: Number(v.id) || idx + 1,
                        vendorName: v.vendorName || v.name || `Vendor ${idx + 1}`,
                        emailAddress: v.emailAddress || "",
                        pointOfContact: v.pointOfContact || "",
                        speciality: v.speciality || "",
                        tags: v.tags || "",
                        vendorTags: Array.isArray(v.vendorTags) ? v.vendorTags : undefined,
                      })) as Vendor[]
                    );
                  } else {
                    const vendorIds = parsedVendors.map((v: any) =>
                      typeof v === "object" && v !== null ? Number(v.id) : Number(v)
                    );
                    const mappedVendors = (vendorsData.vendors || []).filter((v: any) => vendorIds.includes(v.id));
                    setSelectedVendors(mappedVendors);
                  }
                }
              } catch (e) { }
            }
          } else {
            setRfqNumber(`RFQ-${Math.floor(Math.random() * 1000000)}`); // Simulated auto-gen
          }
        }
      } catch (err) {
        toast.error("Failed to load catalog data");
      } finally {
        if (!cancelled) setInitialLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [isEdit, id]);

  // Derived filtered lists
  const filteredItems = allCatalogItems.filter(i => {
    const isItemScope =
      i.item_type === "Make Sell" ||
      i.item_type === "Make Only" ||
      i.inventory_category === "Assemblies Component";
    const matchesScope = scope === "item" ? isItemScope : !isItemScope;

    if (!matchesScope) return false;

    const query = itemSearch.toLowerCase();
    return (
      (i.itemName || "").toLowerCase().includes(query) ||
      (i.itemId || "").toString().toLowerCase().includes(query) ||
      (i.itemSubtitle || "").toLowerCase().includes(query) ||
      (i.description || "").toLowerCase().includes(query)
    );
  });

  const ITEMS_PER_PAGE = 10;
  const totalItemPages = Math.max(1, Math.ceil(filteredItems.length / ITEMS_PER_PAGE));
  const pageItems = filteredItems.slice((itemPage - 1) * ITEMS_PER_PAGE, itemPage * ITEMS_PER_PAGE);

  useEffect(() => {
    setItemPage(1);
  }, [itemSearch, scope, filteredItems.length]);

  const filteredVendors = allVendors.filter((v) => {
    if (!vendorMatchesFilterTags(v, vendorFilterTags)) return false;
    const query = vendorSearch.toLowerCase().trim();
    if (!query) return true;
    return (
      v.vendorName.toLowerCase().includes(query) ||
      (v.emailAddress || "").toLowerCase().includes(query) ||
      (v.pointOfContact || "").toLowerCase().includes(query) ||
      vendorSpecialityLabel(v.speciality)?.toLowerCase().includes(query) ||
      false
    );
  });

  const VENDORS_PER_PAGE = 10;
  const totalVendorPages = Math.max(1, Math.ceil(filteredVendors.length / VENDORS_PER_PAGE));
  const pageVendors = filteredVendors.slice((vendorPage - 1) * VENDORS_PER_PAGE, vendorPage * VENDORS_PER_PAGE);

  useEffect(() => {
    setVendorPage(1);
  }, [vendorSearch, vendorFilterTags, filteredVendors.length]);

  useEffect(() => {
    if (currentStep === 5 && isEdit && id) {
      void loadEmailDispatchHistory();
    }
  }, [currentStep, isEdit, id]);

  useEffect(() => {
    if (!allCatalogItems.length) return;
    setSelectedItems((prev) => {
      let changed = false;
      const next = prev.map((item) => {
        const catalog = allCatalogItems.find((entry) => entry.id === item.itemId);
        if (!catalog) return item;
        const fromItem = rfqItemDetailDefaults(catalog);
        const patch: Partial<RfqItem> = {};
        if (!item.itemDocumentsLoaded) {
          const existing = rfqItemFiles(item);
          const seen = new Set(existing.map((file) => file.path.toLowerCase()));
          const extra = drawingsFromCatalogItem(catalog).filter((file) => !seen.has(file.path.toLowerCase()));
          const attachments = [...existing, ...extra];
          patch.attachments = attachments;
          patch.itemDocumentsLoaded = true;
          if (!item.drawing && attachments[0]) patch.drawing = attachments[0];
        }
        if (!item.itemImage && fromItem.itemImage) patch.itemImage = fromItem.itemImage;
        if (!item.description && fromItem.description) patch.description = fromItem.description;
        if ((!item.unit || item.unit === "Pcs") && fromItem.unit) patch.unit = fromItem.unit;
        if (!item.material && fromItem.material) patch.material = fromItem.material;
        if (!item.specifications || item.specifications === "As per drawing") {
          if (fromItem.specifications !== item.specifications) patch.specifications = fromItem.specifications;
        }
        if (!Object.keys(patch).length) return item;
        changed = true;
        return { ...item, ...patch };
      });
      return changed ? next : prev;
    });
  }, [allCatalogItems, selectedItems]);

  // Handlers
  const handleToggleItem = (item: CatalogItem) => {
    setIsDirty(true);
    setSelectedItems(prev => {
      const exists = prev.find(p => p.itemId === item.id);
      if (exists) return prev.filter(p => p.itemId !== item.id);
      // TP / lead time stay empty unless the user enters them (optional; omitted from email when blank/0).
      const newItem: RfqItem = {
        itemId: item.id,
        itemName: item.itemName || "Unknown",
        category: item.speciality || "General",
        targetPrice: null,
        leadTime: "",
        inStock: item.inventory?.quantityOnHand || 0,
        qty: 1,
        total: null,
        ...rfqItemDetailDefaults(item),
      };
      return [...prev, newItem];
    });
  };

  const handleUpdateItemQty = (itemId: number, qty: number) => {
    setIsDirty(true);
    setSelectedItems(prev => prev.map(p => {
      if (p.itemId === itemId) {
        const newQty = Math.max(1, qty);
        return { ...p, qty: newQty, total: rfqLineTotal(newQty, p.targetPrice) };
      }
      return p;
    }));
  };

  const handleToggleVendor = (vendor: Vendor) => {
    setIsDirty(true);
    setSelectedVendors(prev => {
      const exists = prev.find(v => v.id === vendor.id);
      if (exists) return prev.filter(v => v.id !== vendor.id);
      return [...prev, vendor];
    });
  };

  const handleSelectAllItems = () => {
    setIsDirty(true);
    setSelectedItems(prev => {
      const itemIds = new Set(prev.map(item => item.itemId));
      const newItems = pageItems
        .filter(item => !itemIds.has(item.id))
        .map(item => {
          return {
            itemId: item.id,
            itemName: item.itemName || "Unknown",
            category: item.speciality || "General",
            targetPrice: null,
            leadTime: "",
            inStock: item.inventory?.quantityOnHand || 0,
            qty: 1,
            total: null,
            ...rfqItemDetailDefaults(item),
          };
        });
      return [...prev, ...newItems];
    });
  };

  const handleDeselectAllItems = () => {
    setIsDirty(true);
    setSelectedItems(prev => prev.filter(item => !pageItems.some(pageItem => pageItem.id === item.itemId)));
  };

  const handleToggleItemSelectionForPage = () => {
    const allSelected = pageItems.every(item => selectedItems.some(selected => selected.itemId === item.id));
    if (allSelected) {
      handleDeselectAllItems();
    } else {
      handleSelectAllItems();
    }
  };

  const handleSelectAllVendors = () => {
    setIsDirty(true);
    setSelectedVendors(prev => {
      const vendorIds = new Set(prev.map(v => v.id));
      const newVendors = pageVendors.filter(vendor => !vendorIds.has(vendor.id));
      return [...prev, ...newVendors];
    });
  };

  const handleDeselectAllVendors = () => {
    setIsDirty(true);
    setSelectedVendors(prev => prev.filter(v => !pageVendors.some(pv => pv.id === v.id)));
  };

  const handleToggleVendorSelectionForPage = () => {
    const allSelected = pageVendors.every(vendor => selectedVendors.some(selected => selected.id === vendor.id));
    if (allSelected) {
      handleDeselectAllVendors();
    } else {
      handleSelectAllVendors();
    }
  };

  const handleUpdateItemTargetPrice = (itemId: number, price: number | null) => {
    setIsDirty(true);
    setSelectedItems(prev => prev.map(p => {
      if (p.itemId === itemId) {
        const newPrice = price == null ? null : rfqTargetPriceFromRaw(price);
        return { ...p, targetPrice: newPrice, total: rfqLineTotal(p.qty, newPrice) };
      }
      return p;
    }));
  };

  const handleUpdateItemLeadTime = (itemId: number, leadTime: string) => {
    setIsDirty(true);
    setSelectedItems(prev => prev.map(p => {
      if (p.itemId === itemId) {
        return { ...p, leadTime: leadTime.trim() };
      }
      return p;
    }));
  };

  const handleNext = () => {
    if (currentStep === 2 && selectedItems.length === 0) {
      toast.error("Please select at least one item before proceeding.");
      return;
    }
    if (currentStep === 3 && selectedVendors.length === 0) {
      toast.error("Please select at least one vendor before proceeding.");
      return;
    }
    setCurrentStep(prev => Math.min(5, prev + 1));
  };

  const handleBack = () => {
    setCurrentStep(prev => Math.max(1, prev - 1));
  };

  const validateBeforeSave = () => {
    if (selectedItems.length === 0) {
      toast.error("Please select at least one item.");
      return false;
    }
    if (selectedVendors.length === 0) {
      toast.error("Please select at least one vendor.");
      return false;
    }
    return true;
  };

  const handleSendClick = () => {
    if (!validateBeforeSave()) return;
    setSubmitIntent(isHistoricView ? "save" : "send");
    setSubmitState("confirm");
  };

  const handleResendClick = () => {
    if (!validateBeforeSave()) return;
    setSubmitIntent("resend");
    setSubmitState("confirm");
  };

  const performSubmit = async () => {
    setLoading(true);
    setSubmitState('sending');
    try {
      const dispatchEmail = submitIntent === "send" || submitIntent === "resend";
      const payload = {
        id: isEdit ? Number(id) : undefined,
        rfqNumber,
        scope,
        dueDate,
        items: selectedItems,
        vendors: selectedVendors.map(v => v.id),
        internalNotes,
        attachments: shareableFiles.map(a => a.path),
        emailAttachments: selectedAttachments,
        subject: emailSubject,
        message: emailBody,
        status: dispatchEmail ? "Sent" : rfqRecordStatus || "Sent",
        sendEmail: dispatchEmail,
      };

      const res = await fetch("/api/purchase-order/rfqs/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error("Failed to save RFQ");

      const data = await res.json();
      if (data?.rfq) {
        setRfqRecordStatus(data.rfq.status || rfqRecordStatus);
        const ts = data.rfq.updatedAt || data.rfq.createdAt;
        if (ts) {
          setSentAtLabel(
            new Date(ts).toLocaleString("en-GB", {
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })
          );
        }
      }
      if (submitIntent === "send" || submitIntent === "resend") {
        void loadEmailDispatchHistory();
      }

      setIsDirty(false); // Clear dirty state
      setSubmitState('success');
    } catch (err: any) {
      setSubmitState('idle');
      toast.error(err.message || "Error saving RFQ");
    } finally {
      setLoading(false);
    }
  };

  if (initialLoading) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex items-center justify-center h-64 text-gray-500">Loading RFQ Form...</div>
      </DashboardLayout>
    );
  }

  const steps = [
    { number: 1, label: "Scope" },
    { number: 2, label: "Items" },
    { number: 3, label: "Vendors" },
    { number: 4, label: "Details" },
    { number: 5, label: "Email" }
  ];

  return (
    <DashboardLayout hideHeader>
      <UnsavedChangesGuard isDirty={isDirty} />

      <form onSubmit={e => e.preventDefault()} onChangeCapture={() => setIsDirty(true)}>
        <FormHeroShell
          breadcrumbs={[
            { label: "Purchase Orders", href: "/purchase-orders" },
            { label: "RFQs", href: "/rfqs" },
            { label: isEdit ? "Edit RFQ" : "Create RFQ" }
          ]}
          title={
            isEdit
              ? isHistoricView
                ? `RFQ ${rfqNumber}`
                : `Edit RFQ ${rfqNumber}`
              : "Create Request for Quotation"
          }
          subtitle={
            isHistoricView
              ? "This RFQ was already sent. Jump between steps to edit; step 5 shows recipients, items, attachments, and the email."
              : "Complete RFQ details step-by-step to send pricing requests to vendors."
          }
          historyEntityType={isEdit ? "rfq" : undefined}
          historyEntityId={isEdit && id ? Number(id) : undefined}
          headerActions={
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate("/rfqs")}
                className="px-4 py-2.5 text-sm font-semibold text-white bg-black/40 border border-gray-700 backdrop-blur-md rounded-full hover:bg-black/60 transition-colors"
              >
                Cancel
              </button>
              {currentStep > 1 && (
                <button
                  type="button"
                  onClick={handleBack}
                  className="px-4 py-2.5 text-sm font-semibold text-white bg-black/40 border border-gray-700 backdrop-blur-md rounded-full hover:bg-black/60 transition-colors flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
              )}
              {currentStep < 5 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="px-5 py-2.5 text-sm font-bold text-white bg-[#A00000] border border-red-900 rounded-full hover:bg-red-800 transition-colors flex items-center gap-1.5 shadow-lg"
                >
                  Next
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : isHistoricView ? (
                <>
                  <button
                    type="button"
                    onClick={handleResendClick}
                    disabled={loading}
                    className="px-4 py-2.5 text-sm font-semibold text-white bg-black/40 border border-gray-700 backdrop-blur-md rounded-full hover:bg-black/60 transition-colors disabled:opacity-50 flex items-center gap-2"
                  >
                    <Send className="w-4 h-4" />
                    Resend email
                  </button>
                  <button
                    type="button"
                    onClick={handleSendClick}
                    disabled={loading}
                    className="px-5 py-2.5 text-sm font-bold text-white bg-[#A00000] border border-red-900 rounded-full hover:bg-red-800 transition-colors disabled:opacity-50 flex items-center gap-2 shadow-lg"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {loading ? "Saving..." : "Save changes"}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleSendClick}
                  disabled={loading}
                  className="px-5 py-2.5 text-sm font-bold text-white bg-[#A00000] border border-red-900 rounded-full hover:bg-red-800 transition-colors disabled:opacity-50 flex items-center gap-2 shadow-lg"
                >
                  <Send className="w-4 h-4" />
                  {loading ? "Saving..." : "Save & Send RFQ"}
                </button>
              )}
            </div>
          }
          linkage={
            <div className="overflow-x-auto max-w-full min-w-0 w-full">
            <div className="relative flex justify-between items-center max-w-4xl mx-auto mb-2 px-4 mt-2 w-full min-w-[30rem] sm:min-w-0">
              <div className="absolute top-5 left-0 right-0 h-0.5 bg-white/20 -translate-y-1/2 z-0" />
              <div
                className="absolute top-5 left-0 h-0.5 bg-[#A00000] -translate-y-1/2 z-0 transition-all duration-300"
                style={{ width: `${((currentStep - 1) / (steps.length - 1)) * 100}%` }}
              />

              {steps.map((step) => {
                const isActive = step.number === currentStep;
                const isCompleted = isHistoricView ? step.number !== currentStep : step.number < currentStep;
                const stepReachable = isHistoricView || step.number <= currentStep;
                return (
                  <div key={step.number} className="relative z-10 flex flex-col items-center w-24">
                    <button
                      type="button"
                      onClick={() => {
                        if (stepReachable) setCurrentStep(step.number);
                      }}
                      disabled={!stepReachable}
                      className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm transition-all duration-300 ${isCompleted
                        ? "bg-[#A00000] text-white border-2 border-[#A00000]"
                        : isActive
                          ? "bg-white text-[#A00000] border-2 border-[#A00000] ring-4 ring-red-500/15 scale-110"
                          : "bg-[#1E293B] text-gray-400 border-2 border-gray-700"
                        }`}
                    >
                      {step.number}
                    </button>
                    <span className={`mt-2.5 text-[11px] font-bold uppercase tracking-wider text-center transition-colors duration-300 ${isActive ? "text-white" : "text-gray-400"}`}>
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </div>
            </div>
          }
        >

          {/* STEP 1: Scope */}
          {currentStep === 1 && (
            <FormSection
              title="1. Select RFQ Type"
              subtitle="Choose the type of items you want to request a quotation for."
              icon={<Package className="w-5 h-5 text-gray-400" />}
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-1">
                <button
                  type="button"
                  onClick={() => { setScope("item"); setIsDirty(true); }}
                  className={`relative flex flex-col items-center justify-center gap-4 min-h-[180px] p-8 rounded-2xl border-2 cursor-pointer transition-all text-center ${scope === "item" ? "border-red-600 bg-red-50/30" : "border-gray-100 bg-gray-50 hover:border-gray-300"}`}
                >
                  {scope === "item" && (
                    <div className="absolute top-4 right-4 w-6 h-6 rounded-full bg-red-600 flex items-center justify-center">
                      <div className="w-2.5 h-2.5 bg-white rounded-full" />
                    </div>
                  )}
                  <div className={`p-4 rounded-xl ${scope === "item" ? "bg-red-100 text-red-600" : "bg-white text-gray-500 shadow-sm"}`}>
                    <Wrench className="w-8 h-8" />
                  </div>
                  <h3 className="text-lg font-bold text-gray-900">Item</h3>
                </button>

                <button
                  type="button"
                  onClick={() => { setScope("inventory"); setIsDirty(true); }}
                  className={`relative flex flex-col items-center justify-center gap-4 min-h-[180px] p-8 rounded-2xl border-2 cursor-pointer transition-all text-center ${scope === "inventory" ? "border-red-600 bg-red-50/30" : "border-gray-100 bg-gray-50 hover:border-gray-300"}`}
                >
                  {scope === "inventory" && (
                    <div className="absolute top-4 right-4 w-6 h-6 rounded-full bg-red-600 flex items-center justify-center">
                      <div className="w-2.5 h-2.5 bg-white rounded-full" />
                    </div>
                  )}
                  <div className={`p-4 rounded-xl ${scope === "inventory" ? "bg-red-100 text-red-600" : "bg-white text-gray-500 shadow-sm"}`}>
                    <Package className="w-8 h-8" />
                  </div>
                  <h3 className="text-lg font-bold text-gray-900">Inventory</h3>
                </button>
              </div>
            </FormSection>
          )}

          {/* STEP 2: Components */}
          {currentStep === 2 && (
            <FormSection
              title="2. Select Components"
              subtitle="Choose items to include in this RFQ. Set required quantities."
              icon={<Package className="w-5 h-5 text-gray-400" />}
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search Items..."
                    value={itemSearch}
                    onChange={e => setItemSearch(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
                  />
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-sm font-semibold text-gray-600">{selectedItems.length} Selected</span>
                  {selectedItems.length > 0 && (
                    <button type="button" onClick={() => { setSelectedItems([]); setIsDirty(true); }} className="px-4 py-2 bg-red-700 text-white text-sm font-bold rounded-xl hover:bg-red-800 transition-colors">
                      Clear Selection
                    </button>
                  )}
                </div>
              </div>

              <div className="border border-gray-100 rounded-xl overflow-hidden bg-white">
                <div className="overflow-x-auto min-w-0 max-w-full">
                  <table className="w-full text-sm text-left min-w-[900px]">
                    <thead className="bg-gray-50 text-gray-500 font-semibold border-b border-gray-100">
                      <tr>
                        <th className="px-4 py-3 w-12">
                          <input
                            type="checkbox"
                            checked={pageItems.length > 0 && pageItems.every(item => selectedItems.some(selected => selected.itemId === item.id))}
                            onChange={handleToggleItemSelectionForPage}
                            className="w-4 h-4 text-red-600 rounded border-gray-300 focus:ring-red-500"
                          />
                        </th>
                        <th className="px-4 py-3">Item</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Target Price</th>
                        <th className="px-4 py-3">In Stock</th>
                        <th className="px-4 py-3">Lead Time</th>
                        <th className="px-4 py-3 w-32">QTY</th>
                        <th className="px-4 py-3 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {pageItems.map(item => {
                        const selected = selectedItems.find(s => s.itemId === item.id);
                        const suggestedPrice = catalogSuggestedTargetPrice(item);
                        const thumbPath = getItemPreviewSource(item);
                        const descriptionLine = catalogItemDescriptionLine(item);
                        return (
                          <tr key={item.id} className={`hover:bg-gray-50 transition-colors ${selected ? 'bg-red-50/30' : ''}`}>
                            <td className="px-4 py-3">
                              <input
                                type="checkbox"
                                checked={!!selected}
                                onChange={() => handleToggleItem(item)}
                                className="w-4 h-4 text-red-600 rounded border-gray-300 focus:ring-red-500"
                              />
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-start gap-3 min-w-0">
                                <div
                                  className="w-10 h-10 rounded-lg bg-[#eceff3] border border-gray-200 overflow-visible shrink-0 flex items-center justify-center relative"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {thumbPath ? (
                                    <AttachmentPreview
                                      path={thumbPath}
                                      name={item.itemName || item.itemTitle}
                                      openHref={item.id ? itemDetailHref(item.id) : null}
                                      showName={false}
                                      compact
                                      thumbnailClassName="w-10 h-10 rounded-lg"
                                      showHoverPreview={true}
                                      popupZoom={true}
                                      interactive={false}
                                    />
                                  ) : (
                                    <Package className="w-5 h-5 text-gray-400" />
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="font-semibold text-gray-900 truncate">{item.itemName || "Unknown"}</div>
                                  {descriptionLine ? (
                                    <div className="text-xs text-gray-500 mt-0.5 max-w-md line-clamp-2 break-words">
                                      {descriptionLine}
                                    </div>
                                  ) : null}
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-gray-500">{item.speciality || "General"}</td>
                            <td className="px-4 py-3">
                              {selected ? (
                                <div className="flex items-center gap-2">
                                  <span className="text-gray-500">£</span>
                                  <input
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    placeholder="Optional"
                                    value={selected.targetPrice ?? ""}
                                    onChange={(e) => {
                                      const raw = e.target.value.trim();
                                      if (raw === "") {
                                        handleUpdateItemTargetPrice(item.id, null);
                                        return;
                                      }
                                      const parsed = parseFloat(raw);
                                      handleUpdateItemTargetPrice(
                                        item.id,
                                        Number.isFinite(parsed) ? parsed : null
                                      );
                                    }}
                                    className="w-24 px-2 py-1 bg-white border border-gray-200 rounded text-sm focus:outline-none focus:border-red-500"
                                  />
                                </div>
                              ) : (
                                <span className="text-gray-500">{formatRfqMoney(suggestedPrice)}</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-gray-500">{item.inventory?.quantityOnHand || 0} pcs</td>
                            <td className="px-4 py-3 whitespace-nowrap min-w-[148px]">
                              {selected ? (
                                <select
                                  value={selected.leadTime || ""}
                                  onChange={(e) => handleUpdateItemLeadTime(item.id, e.target.value)}
                                  className="w-full max-w-[168px] h-9 px-3 text-xs font-semibold border-2 border-gray-300 bg-gray-50 text-gray-900 rounded-full shadow-sm focus:outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/15 cursor-pointer hover:border-gray-400"
                                >
                                  <option value="">Lead time…</option>
                                  {LEAD_TIME_OPTIONS.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                  {selected.leadTime && !LEAD_TIME_OPTIONS.includes(selected.leadTime) && (
                                    <option value={selected.leadTime}>{selected.leadTime}</option>
                                  )}
                                </select>
                              ) : (
                                <span className="text-gray-500">{defaultCatalogLeadTime(item) || "—"}</span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              {selected ? (
                                <div className="flex items-center justify-between gap-2 bg-white border border-gray-200 rounded-lg px-2 py-1">
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateItemQty(item.id, selected.qty - 1)}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-gray-200 bg-gray-50 text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition"
                                    aria-label="Decrease quantity"
                                  >
                                    <Minus size={14} />
                                  </button>
                                  <input
                                    type="number"
                                    min={1}
                                    value={selected.qty}
                                    onChange={e => handleUpdateItemQty(item.id, parseInt(e.target.value) || 1)}
                                    className="w-16 text-center text-sm font-semibold text-gray-900 outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateItemQty(item.id, selected.qty + 1)}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-gray-200 bg-gray-50 text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition"
                                    aria-label="Increase quantity"
                                  >
                                    <Plus size={14} />
                                  </button>
                                </div>
                              ) : (
                                <span className="text-gray-300">-</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right font-bold text-gray-900">
                              {formatRfqMoney(selected ? selected.total : suggestedPrice)}
                            </td>
                          </tr>
                        );
                      })}
                      {pageItems.length === 0 && (
                        <tr>
                          <td colSpan={8} className="px-4 py-8 text-center text-gray-500">No items found.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  <div className="bg-gray-50 px-4 py-3 border-t border-gray-100 text-xs text-gray-500 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <span>Showing {pageItems.length} of {filteredItems.length} Items</span>
                    {filteredItems.length > ITEMS_PER_PAGE && (
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setItemPage((prev) => Math.max(1, prev - 1))}
                          disabled={itemPage === 1}
                          className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-gray-700 disabled:cursor-not-allowed disabled:opacity-50 hover:bg-gray-50"
                        >
                          Previous
                        </button>
                        <span className="text-xs text-gray-500">Page {itemPage} of {totalItemPages}</span>
                        <button
                          type="button"
                          onClick={() => setItemPage((prev) => Math.min(totalItemPages, prev + 1))}
                          disabled={itemPage === totalItemPages}
                          className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-gray-700 disabled:cursor-not-allowed disabled:opacity-50 hover:bg-gray-50"
                        >
                          Next
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </FormSection>
          )}

          {/* STEP 3: Vendors */}
          {currentStep === 3 && (
            <FormSection
              title="3. Select Vendor"
              subtitle="Choose suppliers to receive this RFQ."
              icon={<Users className="w-5 h-5 text-gray-400" />}
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 mb-4">
                <div className="flex flex-col sm:flex-row gap-3 flex-1 min-w-0">
                  <div className="relative flex-1 min-w-0" ref={vendorTagFilterRef}>
                    <Tags className="w-4 h-4 absolute left-3 top-3 text-gray-400 z-10 pointer-events-none" />
                    <div
                      className="flex flex-wrap items-center gap-1.5 min-h-[42px] w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus-within:ring-2 focus-within:ring-red-500/20 focus-within:border-red-500"
                      onClick={() => setVendorTagSuggestOpen(true)}
                    >
                      {vendorFilterTags.map((tag, idx) => (
                        <span
                          key={`${normalizeVendorTagKey(tag)}-${idx}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-50 text-red-800 border border-red-200 rounded-md text-xs font-semibold"
                        >
                          {tag}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeVendorFilterTag(idx);
                            }}
                            className="text-red-700 hover:text-red-900 leading-none"
                            aria-label={`Remove filter ${tag}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                      <input
                        type="text"
                        value={vendorTagDraft}
                        onChange={(e) => {
                          setVendorTagDraft(e.target.value);
                          setVendorTagSuggestOpen(true);
                        }}
                        onFocus={() => setVendorTagSuggestOpen(true)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            const draft = vendorTagDraft.trim();
                            if (!draft) return;
                            const exact = vendorTagSuggestions.find(
                              (t) => normalizeVendorTagKey(t) === normalizeVendorTagKey(draft)
                            );
                            addVendorFilterTag(exact || draft);
                          } else if (e.key === "Backspace" && !vendorTagDraft && vendorFilterTags.length > 0) {
                            removeVendorFilterTag(vendorFilterTags.length - 1);
                          }
                        }}
                        placeholder={
                          vendorFilterTags.length
                            ? "Add another tag…"
                            : "Filter by tag — type and press Enter"
                        }
                        className="flex-1 min-w-[140px] bg-transparent border-none outline-none text-sm text-gray-900 placeholder:text-gray-400"
                      />
                    </div>
                    {vendorTagSuggestOpen && (vendorTagSuggestions.length > 0 || vendorTagDraft.trim()) && (
                      <div className="absolute top-full left-0 right-0 mt-1 z-50 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden max-h-48 overflow-y-auto">
                        {vendorTagSuggestions.map((tag) => (
                          <button
                            key={normalizeVendorTagKey(tag)}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => addVendorFilterTag(tag)}
                            className="w-full text-left px-3 py-2 text-sm text-gray-800 hover:bg-gray-50 border-b border-gray-50 last:border-0"
                          >
                            {tag}
                          </button>
                        ))}
                        {vendorTagDraft.trim() &&
                          !vendorTagSuggestions.some(
                            (t) => normalizeVendorTagKey(t) === normalizeVendorTagKey(vendorTagDraft)
                          ) &&
                          !vendorFilterTags.some(
                            (t) => normalizeVendorTagKey(t) === normalizeVendorTagKey(vendorTagDraft)
                          ) && (
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => addVendorFilterTag(vendorTagDraft)}
                              className="w-full text-left px-3 py-2 text-sm font-semibold text-[#A00000] hover:bg-red-50"
                            >
                              Add tag &ldquo;{vendorTagDraft.trim()}&rdquo;
                            </button>
                          )}
                      </div>
                    )}
                  </div>
                  <div className="relative w-full sm:max-w-[240px] shrink-0">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Name, email, contact…"
                      value={vendorSearch}
                      onChange={(e) => setVendorSearch(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="text-sm font-semibold text-gray-600">{selectedVendors.length} Selected</span>
                  {selectedVendors.length > 0 && (
                    <button type="button" onClick={() => { setSelectedVendors([]); setIsDirty(true); }} className="px-4 py-2 bg-red-700 text-white text-sm font-bold rounded-xl hover:bg-red-800 transition-colors">
                      Clear Selection
                    </button>
                  )}
                </div>
              </div>

              <div className="border border-gray-100 rounded-xl overflow-hidden bg-white">
                <div className="overflow-x-auto min-w-0 max-w-full">
                  <table className="w-full text-sm text-left min-w-[700px]">
                    <thead className="bg-gray-50 text-gray-500 font-semibold border-b border-gray-100">
                      <tr>
                        <th className="px-4 py-3 w-12">
                          <input
                            type="checkbox"
                            checked={pageVendors.length > 0 && pageVendors.every(vendor => selectedVendors.some(selected => selected.id === vendor.id))}
                            onChange={handleToggleVendorSelectionForPage}
                            className="w-4 h-4 text-red-600 rounded border-gray-300 focus:ring-red-500"
                          />
                        </th>
                        <th className="px-4 py-3">Vendor Name</th>
                        <th className="px-4 py-3">Email</th>
                        <th className="px-4 py-3">Contact</th>
                        <th className="px-4 py-3">Speciality & Tags</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {pageVendors.map(vendor => {
                        const selected = selectedVendors.find(s => s.id === vendor.id);
                        const speciality = vendorSpecialityLabel(vendor.speciality);
                        return (
                          <tr key={vendor.id} className={`hover:bg-gray-50 transition-colors ${selected ? 'bg-red-50/30' : ''}`}>
                            <td className="px-4 py-3">
                              <input
                                type="checkbox"
                                checked={!!selected}
                                onChange={() => handleToggleVendor(vendor)}
                                className="w-4 h-4 text-red-600 rounded border-gray-300 focus:ring-red-500"
                              />
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-full bg-gray-100 border border-gray-200 flex-shrink-0 overflow-hidden flex items-center justify-center">
                                  {vendor.profilePicture ? (
                                    <img src={vendor.profilePicture} alt={vendor.vendorName} className="w-full h-full object-cover" />
                                  ) : (
                                    <span className="text-[10px] font-bold text-gray-500">{vendor.vendorName?.substring(0, 2).toUpperCase()}</span>
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-bold text-gray-900">{vendor.vendorName}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-gray-500">{vendor.emailAddress || "N/A"}</td>
                            <td className="px-4 py-3 text-gray-500">{vendor.pointOfContact || vendor.phoneNo || "N/A"}</td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-1 flex-wrap">
                                {speciality && (
                                  <span className="px-2 py-0.5 bg-blue-50 text-blue-600 rounded text-xs font-semibold">
                                    {speciality}
                                  </span>
                                )}
                                <VendorTagPills vendor={vendor} />
                                {!speciality && !vendorHasTags(vendor) && (
                                  <span className="text-gray-400 text-xs italic">None</span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {pageVendors.length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-4 py-8 text-center text-gray-500">No vendors found.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  <div className="bg-gray-50 px-4 py-3 border-t border-gray-100 text-xs text-gray-500 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <span>Showing {pageVendors.length} of {filteredVendors.length} Vendors</span>
                    {filteredVendors.length > VENDORS_PER_PAGE && (
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setVendorPage((prev) => Math.max(1, prev - 1))}
                          disabled={vendorPage === 1}
                          className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-gray-700 disabled:cursor-not-allowed disabled:opacity-50 hover:bg-gray-50"
                        >
                          Previous
                        </button>
                        <span className="text-xs text-gray-500">Page {vendorPage} of {totalVendorPages}</span>
                        <button
                          type="button"
                          onClick={() => setVendorPage((prev) => Math.min(totalVendorPages, prev + 1))}
                          disabled={vendorPage === totalVendorPages}
                          className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-gray-700 disabled:cursor-not-allowed disabled:opacity-50 hover:bg-gray-50"
                        >
                          Next
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </FormSection>
          )}

          {/* STEP 4: Per-item drawings */}
          {currentStep === 4 && (
            <RfqItemDrawingsPanel
              rfqNumber={rfqNumber}
              dueDate={dueDate}
              onDueDateChange={(value) => {
                setDueDate(value);
                setIsDirty(true);
              }}
              internalNotes={internalNotes}
              onInternalNotesChange={(value) => {
                setInternalNotes(value);
                setIsDirty(true);
              }}
              items={selectedItems}
              catalogItems={allCatalogItems}
              scope={scope}
              legacyFiles={legacyAttachments}
              onChangeItem={(itemId, patch) => {
                setIsDirty(true);
                setSelectedItems((prev) =>
                  prev.map((item) => {
                    if (item.itemId !== itemId) return item;
                    const next = { ...item, ...patch };
                    if (patch.qty != null) {
                      next.qty = Math.max(1, Number(patch.qty) || 1);
                      next.total = rfqLineTotal(next.qty, next.targetPrice);
                    }
                    return next;
                  })
                );
              }}
              onAddCatalogItem={handleToggleItem}
              onUseLegacyFile={(itemId, file) => {
                setIsDirty(true);
                setSelectedItems((prev) =>
                  prev.map((item) =>
                    item.itemId === itemId
                      ? {
                          ...item,
                          attachments: [
                            ...rfqItemFiles(item).filter((entry) => entry.path !== file.path),
                            { name: file.name, path: file.path, annotatedPath: null, shapes: [], source: "upload" as const },
                          ],
                          drawing: item.drawing?.path
                            ? item.drawing
                            : { name: file.name, path: file.path, annotatedPath: null, shapes: [], source: "upload" as const },
                        }
                      : item
                  )
                );
                setLegacyAttachments((prev) => prev.filter((entry) => entry.path !== file.path));
                void itemService.appendAttachments(itemId, [file.path]).catch(() => {
                  toast.error("Saved on this RFQ, but could not add the file to the item.");
                });
              }}
            />
          )}

          {/* STEP 5: Summary + email */}
          {currentStep === 5 && (
            <div className="space-y-6">
              {isHistoricView && (
                <div className="rounded-2xl border-2 border-emerald-200 bg-white shadow-md overflow-hidden">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between px-5 py-4 bg-gradient-to-r from-emerald-50 via-white to-white border-b border-emerald-100">
                    <div className="flex items-start gap-3">
                      <div className="w-11 h-11 rounded-xl bg-emerald-100 border border-emerald-200 flex items-center justify-center shrink-0 shadow-sm">
                        <History className="w-5 h-5 text-emerald-800" />
                      </div>
                      <div>
                        <p className="text-base font-bold text-emerald-950">Already dispatched to vendors</p>
                        <p className="text-xs text-emerald-900/80 mt-1 max-w-xl leading-relaxed">
                          {sentAtLabel ? `Last updated ${sentAtLabel}. ` : ""}
                          Edit any step, then <strong>Save changes</strong>. Use <strong>Resend email</strong> only when you need another BCC dispatch.
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 self-start sm:self-center">
                      <RfqStatusPill status={rfqRecordStatus} />
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
                <div className="flex flex-col rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden min-h-[220px]">
                  <div className="flex items-center gap-3 px-4 py-3 bg-gradient-to-r from-gray-50 to-white border-b border-gray-100">
                    <div className="w-9 h-9 rounded-full bg-red-50 border border-red-100 flex items-center justify-center">
                      <Users className="w-4 h-4 text-[#A00000]" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-gray-900">Recipients (BCC)</h4>
                      <p className="text-xs text-gray-500 truncate">{selectedVendors.length} supplier(s)</p>
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto max-h-56">
                    {selectedVendors.length === 0 ? (
                      <p className="px-4 py-8 text-sm text-gray-500 text-center">No vendors — step 3</p>
                    ) : (
                      <ul className="divide-y divide-gray-100">
                        {selectedVendors.map((v) => (
                          <li key={v.id} className="flex items-center gap-3 px-4 py-2.5">
                            <VendorAvatar logoUrl={v.profilePicture} name={v.vendorName} size="sm" />
                            <div className="flex-1 min-w-0">
                              <div className="font-semibold text-sm text-gray-900 truncate">{v.vendorName}</div>
                              <VendorTagPills vendor={v} className="mt-0.5" />
                              <div className="text-xs text-gray-500 flex items-center gap-1 truncate mt-0.5">
                                <Mail className="w-3 h-3 shrink-0" />
                                {v.emailAddress || "—"}
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="flex flex-col rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden min-h-[220px]">
                  <div className="flex items-center gap-3 px-4 py-3 bg-gradient-to-r from-gray-50 to-white border-b border-gray-100">
                    <div className="w-9 h-9 rounded-full bg-red-50 border border-red-100 flex items-center justify-center">
                      <Package className="w-4 h-4 text-[#A00000]" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-gray-900">Items requested</h4>
                      <p className="text-xs text-gray-500">{selectedItems.length} line(s)</p>
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto max-h-56">
                    {selectedItems.length === 0 ? (
                      <p className="px-4 py-8 text-sm text-gray-500 text-center">No items — step 2</p>
                    ) : (
                      <ul className="divide-y divide-gray-100">
                        {selectedItems.map((it) => (
                          <li key={it.itemId} className="flex items-center gap-2 px-4 py-2.5">
                            <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-100 flex items-center justify-center shrink-0">
                              <Package className="w-3.5 h-3.5 text-amber-800" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="font-semibold text-sm text-gray-900 truncate">{it.itemName}</div>
                              <div className="text-xs text-gray-500">
                                Qty {it.qty}
                                {rfqTargetPriceFromRaw(it.targetPrice) != null
                                  ? ` · ${formatRfqMoney(it.targetPrice)}`
                                  : ""}
                                {rfqLeadTimeForEmail(it.leadTime) ? ` · ${rfqLeadTimeForEmail(it.leadTime)}` : ""}
                              </div>
                            </div>
                            <div className="text-xs font-bold text-gray-900 shrink-0">
                              {formatRfqMoney(it.total)}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="flex flex-col rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden min-h-[220px] md:col-span-2 xl:col-span-1">
                  <div className="flex items-center gap-3 px-4 py-3 bg-gradient-to-r from-gray-50 to-white border-b border-gray-100">
                    <div className="w-9 h-9 rounded-full bg-red-50 border border-red-100 flex items-center justify-center">
                      <Paperclip className="w-4 h-4 text-[#A00000]" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-gray-900">Drawings</h4>
                      <p className="text-xs text-gray-500">{shareableFiles.length} file(s)</p>
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto max-h-56">
                    {shareableFiles.length === 0 ? (
                      <p className="px-4 py-8 text-sm text-gray-500 text-center">No drawings on the selected items</p>
                    ) : (
                      <ul className="divide-y divide-gray-100">
                        {shareableFiles.map((f) => {
                          const isChecked = selectedAttachments.includes(f.path);
                          return (
                            <li key={f.path} className="flex items-center gap-2 px-4 py-2.5">
                              <FileText className="w-4 h-4 text-gray-400 shrink-0" />
                              <div className="min-w-0 flex-1">
                                <a
                                  href={f.path.startsWith("/") ? f.path : `/${f.path}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="block text-xs font-semibold text-[#A00000] hover:underline truncate"
                                >
                                  {f.name || f.path.split("/").pop()}
                                </a>
                                {f.itemName && <p className="text-[10px] text-gray-400 truncate">{f.itemName}</p>}
                              </div>
                              <label className="flex items-center gap-1 text-[10px] font-bold text-gray-600 shrink-0">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => {
                                    if (isChecked) dismissedAttachmentPaths.current.add(f.path);
                                    else dismissedAttachmentPaths.current.delete(f.path);
                                    setSelectedAttachments((prev) =>
                                      isChecked ? prev.filter((p) => p !== f.path) : [...prev, f.path]
                                    );
                                  }}
                                  className="w-3 h-3 text-red-600 rounded border-gray-300"
                                />
                                {isHistoricView ? "Resend" : "Send"}
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              </div>

              {isEdit && (
                <div className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden">
                  <div className="flex items-center gap-3 px-4 py-3 bg-gray-50 border-b border-gray-100">
                    <div className="w-9 h-9 rounded-full bg-blue-50 border border-blue-100 flex items-center justify-center">
                      <Send className="w-4 h-4 text-blue-700" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-gray-900">Email dispatch log</h4>
                      <p className="text-xs text-gray-500">Recorded sends and resends for this RFQ</p>
                    </div>
                  </div>
                  {emailDispatchLog.length === 0 ? (
                    <p className="px-4 py-6 text-sm text-gray-500">
                      No dispatched emails recorded yet. They appear here after the first send or resend.
                    </p>
                  ) : (
                    <ul className="divide-y divide-gray-100 max-h-48 overflow-y-auto">
                      {emailDispatchLog.map((entry) => (
                        <li key={entry.id} className="px-4 py-3 text-sm">
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                entry.action === "email_resent"
                                  ? "bg-amber-100 text-amber-900"
                                  : "bg-blue-100 text-blue-900"
                              }`}
                            >
                              {entry.action === "email_resent" ? "Resent" : "Sent"}
                            </span>
                            <span className="text-xs text-gray-500">
                              {entry.updatedAt
                                ? new Date(entry.updatedAt).toLocaleString("en-GB", {
                                    day: "2-digit",
                                    month: "short",
                                    year: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })
                                : "—"}
                              {entry.updatedBy ? ` · ${entry.updatedBy}` : ""}
                            </span>
                          </div>
                          <p className="text-xs text-gray-700 leading-relaxed">{entry.summary || "RFQ email dispatched."}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <FormSection
                title="Email message"
                subtitle={isHistoricView ? "Subject and body as sent (editable)." : "Preview and customize before sending."}
                icon={<Inbox className="w-5 h-5 text-[#A00000]" />}
                iconWrapClassName="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center border border-red-100"
              >
                <div className="border border-gray-200 rounded-2xl overflow-hidden bg-white">
                  <div className="px-5 py-3 bg-gray-50 border-b border-gray-200 space-y-2 text-sm">
                    <div className="flex gap-3">
                      <span className="w-14 shrink-0 text-gray-400 font-medium">From</span>
                      <span className="text-gray-900">enquiries@strategic-innovations.co.uk</span>
                    </div>
                    <div className="flex gap-3">
                      <span className="w-14 shrink-0 text-gray-400 font-medium">To</span>
                      <span className="text-gray-900">confidential-rfq@strategic.ampracore.com</span>
                    </div>
                    <div className="flex gap-3 items-center">
                      <span className="w-14 shrink-0 text-gray-400 font-medium">Subject</span>
                      <input
                        type="text"
                        value={emailSubject}
                        onChange={(e) => setEmailSubject(e.target.value)}
                        className="flex-1 bg-white border border-gray-200 rounded-lg px-3 py-1.5 font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                      />
                    </div>
                  </div>
                  <textarea
                    value={emailBody}
                    onChange={(e) => setEmailBody(e.target.value)}
                    rows={14}
                    className="w-full p-5 text-sm text-gray-800 focus:outline-none resize-y min-h-[240px]"
                  />
                </div>
              </FormSection>
            </div>
          )}

          {/* Stepper Footer Controls */}
          <div className="mt-8 bg-gray-50 flex items-center justify-between p-6 rounded-2xl border border-gray-200">
            <div>
              {currentStep > 1 ? (
                <button
                  type="button"
                  onClick={handleBack}
                  className="px-5 py-2.5 text-sm font-semibold text-gray-700 bg-white border border-gray-300 rounded-full hover:bg-gray-50 transition-colors flex items-center gap-1.5 shadow-sm"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
              ) : (
                <span className="text-xs text-gray-400 italic">Select a scope type to begin.</span>
              )}
            </div>
            <div>
              {currentStep < 5 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="px-6 py-2.5 text-sm font-bold text-white bg-[#A00000] rounded-full hover:bg-red-800 transition-colors flex items-center gap-1.5 shadow-sm"
                >
                  Next Step
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : isHistoricView ? (
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleResendClick}
                    disabled={loading}
                    className="px-5 py-2.5 text-sm font-semibold text-gray-800 bg-white border border-gray-300 rounded-full hover:bg-gray-50 transition-colors disabled:opacity-50 flex items-center gap-2 shadow-sm"
                  >
                    Resend email
                    <Send className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleSendClick}
                    disabled={loading}
                    className="px-6 py-2.5 text-sm font-bold text-white bg-[#A00000] rounded-full hover:bg-red-800 transition-colors disabled:opacity-50 flex items-center gap-2 shadow-sm"
                  >
                    {loading ? "Saving..." : "Save changes"}
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleSendClick}
                  disabled={loading}
                  className="px-6 py-2.5 text-sm font-bold text-white bg-[#A00000] rounded-full hover:bg-red-800 transition-colors disabled:opacity-50 flex items-center gap-2 shadow-sm"
                >
                  {loading ? "Creating..." : "Save & Send RFQ"}
                  <Send className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </FormHeroShell>
      </form>

      {/* Submit Confirmation Flow Modal */}
      {submitState !== 'idle' && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {submitState === 'confirm' && (
              <div className="p-8 text-center">
                <div className="w-24 h-24 rounded-full border-[6px] border-blue-200 text-blue-400 mx-auto flex items-center justify-center text-[56px] font-medium mb-6">
                  ?
                </div>
                <h3 className="text-3xl font-bold text-gray-700 mb-6 tracking-tight">
                  {submitIntent === "save"
                    ? "Save RFQ changes?"
                    : submitIntent === "resend"
                      ? "Resend RFQ email?"
                      : "Confirm Send RFQ"}
                </h3>
                <p className="text-gray-600 mb-8 text-[17px] leading-relaxed">
                  {submitIntent === "save"
                    ? "Updates will be stored on this RFQ. No email will be sent unless you choose Resend."
                    : submitIntent === "resend"
                      ? "A new BCC email will go to all selected vendors with the current subject, body, and checked attachments."
                      : "Are you sure you want to dispatch this quotation request to the selected suppliers?"}
                </p>
                <div className="flex flex-col sm:flex-row justify-center gap-3">
                  <button
                    onClick={performSubmit}
                    className="px-6 py-3 bg-[#A00000] hover:bg-red-800 text-white font-bold rounded-lg transition-colors"
                  >
                    {submitIntent === "save" ? "Yes, save" : submitIntent === "resend" ? "Yes, resend" : "Yes, Send RFQ"}
                  </button>
                  <button
                    onClick={() => setSubmitState('idle')}
                    className="px-6 py-3 bg-[#6b7280] hover:bg-gray-600 text-white font-bold rounded-lg transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {submitState === 'sending' && (
              <div className="p-12 text-center">
                <h3 className="text-3xl font-bold text-gray-700 mb-6 tracking-tight">Sending RFQ...</h3>
                <p className="text-gray-600 mb-10 text-[17px]">
                  Dispatched in BCC for confidentiality. Please wait...
                </p>
                <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
              </div>
            )}

            {submitState === 'success' && (
              <div className="p-8 text-center">
                <div className="w-24 h-24 rounded-full border-[6px] border-green-100 text-green-400 mx-auto flex items-center justify-center text-[56px] mb-6">
                  <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"></path></svg>
                </div>
                <h3 className="text-3xl font-bold text-gray-700 mb-6 tracking-tight">
                  {submitIntent === "save" ? "RFQ saved" : "RFQ Dispatched!"}
                </h3>
                <p className="text-gray-600 mb-8 text-[17px] leading-relaxed">
                  {submitIntent === "save"
                    ? "Your changes have been saved. Vendors were not emailed."
                    : "Confidential Request for Quotation emails have been successfully sent to all selected vendors in BCC."}
                </p>
                <button
                  onClick={() => {
                    if (submitIntent === "save") setSubmitState("idle");
                    else navigate("/rfqs");
                  }}
                  className="px-10 py-3 bg-[#A00000] hover:bg-red-800 text-white font-bold rounded-lg transition-colors"
                >
                  {submitIntent === "save" ? "Continue editing" : "OK"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};
