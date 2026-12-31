import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Search,
  Users,
  FileText,
  X,
  Plus,
  Minus,
  Paperclip,
  Tags,
  ArrowLeft,
  Upload,
  ExternalLink,
} from "lucide-react";
import { Switch } from "antd";
import { CommentInput } from "../../components/ui/CommentPanel/CommentInput";
import { TRANSACTION_ATTACHMENT_ACCEPT } from "../../lib/transactionAttachmentTypes";
import "../quotations/quotationEmailFigma.css";
import { AnimatedTrash } from "../../components/ui/animated-icons/AnimatedTrash";
import { AppSelect } from "../../components/ui/app-combobox";
import { normalizeRfqStatus } from "../../types/rfq.types";
import { VendorAvatar } from "../../components/shared/VendorAvatar";
import { RfqStatusPill } from "../../components/rfqs/RfqStatusPill";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { TagField, TagGate, TagGateProvider } from "../../components/workflow/TagGate";
import { refreshScreenAccess } from "../../hooks/useScreenAccess";
import { UnsavedChangesGuard } from "../../components/ui/UnsavedChangesGuard";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { QuotationDesignProvider } from "../../components/quotations/design/QuotationDesignProvider";
import { StickyWhenFits } from "../../components/quotations/design/StickyWhenFits";
import { QuotationTextField } from "../../components/quotations/design/QuotationTextField";
import { QDatePicker } from "../../components/quotations/design/QDatePicker";
import { QuotationCollapsibleCardHeader } from "../../components/quotations/QuotationCollapsibleCardHeader";
import { QuotationFieldSelect } from "../../components/quotations/QuotationFieldSelect";
import { QuotationInternalNoteCard } from "../../components/quotations/QuotationInternalNoteCard";
import { CatalogItemSearchField } from "../../components/quotations/design/CatalogItemSearchField";
import { QuotationItemAttachmentsField } from "../../components/quotations/QuotationItemAttachmentsField";
import { QuotationHeaderTabs } from "../../components/quotations/QuotationHeaderTabs";
import { RfqEditHistoryDrawer } from "../../components/rfqs/RfqEditHistoryDrawer";
import { ShinyButton } from "../../components/ui/shiny-button";
import { SpotlightButton } from "../../components/ui/button-2";
import { FormAutosaveInline, type FormAutosaveInlineState } from "../../components/ui/FormAutosaveInline";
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

function vendorSpecialityLabel(speciality?: string | null): string | null {
  const value = (speciality || "").trim();
  if (!value) return null;
  if (/^(none|n\/a|na|-|—)$/i.test(value)) return null;
  return value;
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

function catalogLeadTimeFromDays(days: number): string {
  if (days <= 14) return "1-2 weeks";
  if (days <= 28) return "3-4 weeks";
  if (days <= 42) return "4-6 weeks";
  if (days <= 56) return "6-8 weeks";
  if (days <= 70) return "8-10 weeks";
  if (days <= 84) return "10-12 weeks";
  return `${days} days`;
}

function parseRfqItemLeadTime(raw: Record<string, unknown>): string {
  const direct = String(raw.leadTime ?? raw.lead_time ?? "").trim();
  if (direct) return direct;
  const days = Number(raw.leadTimeDays ?? raw.lead_time_days);
  if (Number.isFinite(days) && days > 0) return catalogLeadTimeFromDays(days);
  return "";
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

  /** Tag notices from an RFQ save; a 403 TAG_LOCKED becomes an error with the lock message. */
  const readRfqSave = async (res: Response, fallback: string) => {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.message || fallback);
    for (const notice of (data?.tagNotices as string[] | undefined) || []) {
      toast(notice, { icon: "🏷️", id: notice, duration: 6000 });
    }
    const rfqId = Number(data?.rfq?.id || id || 0);
    if (rfqId) void refreshScreenAccess("rfq", rfqId);
    return data;
  };
  const [isDirty, setIsDirty] = useState(false);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [saveState, setSaveState] = useState<FormAutosaveInlineState>("saved");
  const [activeTab, setActiveTab] = useState<"details" | "email">("details");
  const [showEditHistory, setShowEditHistory] = useState(false);
  const [rightPanel, setRightPanel] = useState<"overview" | "add-items" | "add-vendors" | "item-detail">("overview");
  const [summaryView, setSummaryView] = useState<"items" | "vendors">("items");
  const [activeDetailItemId, setActiveDetailItemId] = useState<number | null>(null);
  const [detailsCollapsed, setDetailsCollapsed] = useState(false);
  const [vendorsCollapsed, setVendorsCollapsed] = useState(true);
  const [drawingsCollapsed, setDrawingsCollapsed] = useState(true);
  const [emailPreviewCollapsed, setEmailPreviewCollapsed] = useState(true);
  const rightRailRef = useRef<HTMLDivElement>(null);

  // Add Catalogue Item draft state (Quotation-style search-first flow)
  const [draftCatalogItem, setDraftCatalogItem] = useState<CatalogItem | null>(null);
  const [draftQty, setDraftQty] = useState<number>(1);
  const [draftTargetPrice, setDraftTargetPrice] = useState<string>("");
  const [draftLeadTime, setDraftLeadTime] = useState<string>("");
  const [draftItemFiles, setDraftItemFiles] = useState<{ name: string; path: string }[]>([]);
  const [uploadingDraftItemFiles, setUploadingDraftItemFiles] = useState(false);
  const [uploadingRfqFiles, setUploadingRfqFiles] = useState(false);

  const handleUploadDraftItemFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (!incoming.length) return;
    setUploadingDraftItemFiles(true);
    try {
      const uploaded = await Promise.all(
        incoming.map(async (file) => {
          const formData = new FormData();
          formData.append("file", file);
          formData.append("entityType", "RFQ");
          const res = await api.post("/api/uploads", formData, {
            headers: { "Content-Type": "multipart/form-data" },
          });
          return {
            name: file.name,
            path: res.data?.filePath || res.data?.path || "",
          };
        })
      );
      setDraftItemFiles((prev) => [...prev, ...uploaded.filter((u) => u.path)]);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to upload item file");
    } finally {
      setUploadingDraftItemFiles(false);
    }
  };
  const emailUploadRef = useRef<HTMLInputElement>(null);

  const handleAddDraftItemToRfq = () => {
    if (!draftCatalogItem) return;
    setIsDirty(true);
    const parsedPrice = draftTargetPrice.trim() ? rfqTargetPriceFromRaw(parseFloat(draftTargetPrice)) : null;
    const qty = Math.max(1, Number(draftQty) || 1);
    const lead = draftLeadTime.trim();
    setSelectedItems((prev) => {
      const existing = prev.find((p) => p.itemId === draftCatalogItem.id);
      if (existing) {
        return prev.map((p) =>
          p.itemId === draftCatalogItem.id
            ? {
                ...p,
                qty: p.qty + qty,
                targetPrice: parsedPrice ?? p.targetPrice,
                leadTime: lead || p.leadTime,
                total: rfqLineTotal(p.qty + qty, parsedPrice ?? p.targetPrice),
              }
            : p
        );
      }
      const defaults = rfqItemDetailDefaults(draftCatalogItem);
      const extraDrawings = draftItemFiles.map((f) => ({
        id: `d_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        name: f.name,
        path: f.path,
        source: "upload" as const,
        shapes: [],
      }));
      const newItem: RfqItem = {
        itemId: draftCatalogItem.id,
        itemName: draftCatalogItem.itemName || "Unknown",
        category: draftCatalogItem.speciality || "General",
        targetPrice: parsedPrice,
        leadTime: lead,
        inStock: draftCatalogItem.inventory?.quantityOnHand || 0,
        qty,
        total: rfqLineTotal(qty, parsedPrice),
        ...defaults,
        attachments: [...(defaults.attachments || []), ...extraDrawings],
        drawing: defaults.drawing || extraDrawings[0] || null,
      };
      return [...prev, newItem];
    });
    setDraftCatalogItem(null);
    setDraftQty(1);
    setDraftTargetPrice("");
    setDraftLeadTime("");
    setDraftItemFiles([]);
    setSummaryView("items");
  };

  const handleUploadLegacyFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (!incoming.length) return;
    setUploadingRfqFiles(true);
    try {
      const uploaded = await Promise.all(
        incoming.map(async (file) => {
          const form = new FormData();
          form.append("entityType", "RFQ");
          form.append("file", file);
          const res = await api.post("/api/uploads", form, {
            headers: { "Content-Type": "multipart/form-data" },
          });
          const path = res.data?.filePath || res.data?.path;
          if (!path) throw new Error("Upload failed");
          return {
            name: file.name,
            path: String(path),
            itemName: "RFQ Attachment",
            source: "upload" as const,
          };
        })
      );
      setLegacyAttachments((prev) => [...prev, ...uploaded]);
      setIsDirty(true);
      toast.success(`Uploaded ${uploaded.length} file(s)`);
    } catch {
      toast.error("Failed to upload attachment");
    } finally {
      setUploadingRfqFiles(false);
    }
  };

  const openRightPanel = (panel: "overview" | "add-items" | "add-vendors" | "item-detail", detailItemId?: number | null) => {
    if (detailItemId !== undefined) setActiveDetailItemId(detailItemId);
    if (panel === "add-vendors") setSummaryView("vendors");
    else if (panel === "add-items" || panel === "item-detail") setSummaryView("items");
    setRightPanel(panel);
    requestAnimationFrame(() => {
      rightRailRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  };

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
  const [selectedItems, setSelectedItems] = useState<RfqItem[]>([]);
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
  const emailBodyHtml = useMemo(
    () =>
      (emailBody || "")
        .split(/\r?\n/)
        .map((l) => `<div>${l.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>`)
        .join(""),
    [emailBody]
  );

  const handleEmailHtmlChange = (html: string) => {
    if (typeof document === "undefined") return;
    const wrap = document.createElement("div");
    wrap.innerHTML = html || "";
    const text = (wrap.innerText || wrap.textContent || "").replace(/\n{3,}/g, "\n\n");
    setEmailBody(text);
    setIsDirty(true);
  };
  const [rfqRecordStatus, setRfqRecordStatus] = useState<string>("Draft");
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
              const canonicalStatus =
                statusNorm === "sent"
                  ? "Sent"
                  : statusNorm === "answered"
                    ? "Answered"
                    : statusNorm === "closed"
                      ? "Closed"
                      : "Draft";
              setRfqRecordStatus(canonicalStatus);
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

  // Derived scoped item list
  const scopedCatalogItems = allCatalogItems.filter((i) => {
    const isItemScope =
      i.item_type === "Make Sell" ||
      i.item_type === "Make Only" ||
      i.inventory_category === "Assemblies Component";
    return scope === "item" ? isItemScope : !isItemScope;
  });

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
    if (isEdit && id) {
      void loadEmailDispatchHistory();
    }
  }, [isEdit, id]);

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
    const intent: "save" | "send" = isHistoricView ? "save" : "send";
    showConfirmModal({
      title: intent === "save" ? "Save RFQ changes?" : "Send RFQ to vendors?",
      message:
        intent === "save"
          ? "Updates will be stored on this RFQ. No email will be sent unless you choose Resend."
          : "This will dispatch confidential BCC emails with the selected attachments to all chosen vendors.",
      confirmText: intent === "save" ? "Save changes" : "Send RFQ",
      cancelText: "Cancel",
      type: "info",
      onConfirm: () => {
        void performSubmit(intent);
      },
    });
  };

  const handleResendClick = () => {
    if (!validateBeforeSave()) return;
    showConfirmModal({
      title: "Resend RFQ email?",
      message:
        "A new BCC email will go to all selected vendors with the current subject, body, and checked attachments.",
      confirmText: "Yes, resend",
      cancelText: "Cancel",
      type: "info",
      onConfirm: () => {
        void performSubmit("resend");
      },
    });
  };

  const performSubmit = async (intent: "send" | "save" | "resend") => {
    setLoading(true);
    try {
      const dispatchEmail = intent === "send" || intent === "resend";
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

      const data = await readRfqSave(res, "Failed to save RFQ");
      if (data?.rfq) {
        const nextNorm = normalizeRfqStatus(data.rfq.status || (dispatchEmail ? "Sent" : rfqRecordStatus));
        setRfqRecordStatus(
          nextNorm === "sent"
            ? "Sent"
            : nextNorm === "answered"
              ? "Answered"
              : nextNorm === "closed"
                ? "Closed"
                : "Draft"
        );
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
      if (intent === "send" || intent === "resend") {
        void loadEmailDispatchHistory();
      }

      setIsDirty(false); // Clear dirty state
      if (intent === "save") {
        toast.success("RFQ changes saved.");
      } else {
        toast.success("RFQ email dispatched to selected vendors.");
        navigate("/rfqs");
      }
    } catch (err: any) {
      toast.error(err.message || "Error saving RFQ");
    } finally {
      setLoading(false);
    }
  };

  const rfqEstimatedTotal = useMemo(() => {
    let sum = 0;
    let hasAny = false;
    for (const it of selectedItems) {
      if (it.total != null) {
        sum += it.total;
        hasAny = true;
      }
    }
    return hasAny ? sum : null;
  }, [selectedItems]);

  const activeDetailItem = useMemo(
    () => selectedItems.find((it) => it.itemId === activeDetailItemId) ?? null,
    [selectedItems, activeDetailItemId]
  );

  useEffect(() => {
    if (rightPanel === "item-detail" && !activeDetailItem) {
      setRightPanel("overview");
      setActiveDetailItemId(null);
    }
  }, [rightPanel, activeDetailItem]);

  const handleCreateRfq = async () => {
    setLoading(true);
    setSaveState("saving");
    try {
      const payload = {
        rfqNumber,
        scope,
        dueDate,
        items: selectedItems,
        vendors: selectedVendors.map((v) => v.id),
        internalNotes,
        attachments: shareableFiles.map((a) => a.path),
        emailAttachments: selectedAttachments,
        subject: emailSubject,
        message: emailBody,
        status: rfqRecordStatus || "Draft",
        sendEmail: false,
      };
      const res = await fetch("/api/purchase-order/rfqs/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await readRfqSave(res, "Failed to create RFQ");
      setIsDirty(false);
      setSaveState("saved");
      toast.success("RFQ created — fields will now autosave.");
      if (data?.rfq?.id) {
        navigate(`/rfqs/edit/${data.rfq.id}`, { replace: true });
      }
    } catch (err: any) {
      setSaveState("error");
      toast.error(err?.message || "Failed to create RFQ");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isEdit || !id || initialLoading || !isDirty || loading) return;
    setSaveState("pending");
    const timer = window.setTimeout(async () => {
      setSaveState("saving");
      try {
        const payload = {
          id: Number(id),
          rfqNumber,
          scope,
          dueDate,
          items: selectedItems,
          vendors: selectedVendors.map((v) => v.id),
          internalNotes,
          attachments: shareableFiles.map((a) => a.path),
          emailAttachments: selectedAttachments,
          subject: emailSubject,
          message: emailBody,
          status: rfqRecordStatus || "Draft",
          sendEmail: false,
        };
        const res = await fetch("/api/purchase-order/rfqs/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        await readRfqSave(res, "Autosave failed");
        setIsDirty(false);
        setSaveState("saved");
      } catch (err: any) {
        setSaveState("error");
        if (err?.message && err.message !== "Autosave failed") toast.error(err.message, { id: "rfq-autosave-error" });
      }
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [
    isEdit,
    id,
    initialLoading,
    isDirty,
    loading,
    rfqNumber,
    scope,
    dueDate,
    selectedItems,
    selectedVendors,
    internalNotes,
    shareableFiles,
    selectedAttachments,
    emailSubject,
    emailBody,
    rfqRecordStatus,
  ]);

  if (initialLoading) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex items-center justify-center h-64 text-gray-500">Loading RFQ Form...</div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout hideHeader>
      <UnsavedChangesGuard isDirty={isDirty} />
      <TagGateProvider entityType="rfq" entityId={isEdit && id ? Number(id) : null}>
      <QuotationDesignProvider>
        <form
          id="rfq-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!isEdit) handleCreateRfq();
          }}
          onChangeCapture={() => setIsDirty(true)}
        >
          <div id="quotation-form" className="w-full px-3 sm:px-6 pt-3 pb-4 sm:pt-4 sm:pb-5 max-w-full overflow-x-clip">
            <QuotationHeaderTabs
              quotationNumber={rfqNumber || (id ? `Edit RFQ #${id}` : undefined)}
              isEdit={Boolean(isEdit)}
              activeTab={showEditHistory ? "history" : activeTab}
              onTabChange={(t) => {
                if (t === "history") {
                  setShowEditHistory(true);
                  return;
                }
                setShowEditHistory(false);
                setActiveTab(t === "email" ? "email" : "details");
              }}
              saveState={saveState}
              createActionLabel="Create RFQ"
              formId="rfq-form"
              createTitle="Create Request for Quotation"
              saving={loading}
              disabled={loading}
              tabs={[
                { key: "details", label: "Details" },
                { key: "history", label: "History" },
                { key: "email", label: "Email" },
              ]}
              titleBadge={isEdit ? <RfqStatusPill status={rfqRecordStatus} /> : undefined}
              editSubtitle={
                <>
                  {isHistoricView ? (
                    <>
                      <span>Already dispatched to vendors</span>
                      {sentAtLabel && (
                        <>
                          <span aria-hidden>·</span>
                          <span>Last updated {sentAtLabel}</span>
                        </>
                      )}
                    </>
                  ) : (
                    <span>Update RFQ details, items, and vendors</span>
                  )}
                  <span aria-hidden>·</span>
                  <FormAutosaveInline saveState={saveState} quotationStyle />
                </>
              }
              editAction={
                <ShinyButton
                  type="button"
                  onClick={isHistoricView ? handleResendClick : handleSendClick}
                  disabled={loading}
                  loading={loading}
                >
                  {isHistoricView ? "Resend RFQ" : "Send RFQ"}
                </ShinyButton>
              }
            />

            {activeTab === "details" && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start w-full max-w-full">
                {/* LEFT COLUMN: Details Card + Sticky Summary Card */}
                <div className="q-left-col space-y-6 min-w-0">
                  {/* 1. Details Card (QuotationDetailsCard pattern) */}
                  <TagGate sectionKey="rfq_details" label="Details" id="rfq_details">
                  <div className="q-quotation-card">
                    <QuotationCollapsibleCardHeader
                      collapsed={detailsCollapsed}
                      onToggle={() => setDetailsCollapsed((v) => !v)}
                      ariaLabel={detailsCollapsed ? "Expand details" : "Collapse details"}
                    >
                      <h2 className="q-card-title">Details</h2>
                    </QuotationCollapsibleCardHeader>

                    <div className={`q-quotation-card__body-wrap ${detailsCollapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}>
                      <div className="q-quotation-card__body-inner">
                        <div className="q-quotation-card__body">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[9px] sm:gap-3">
                            <div className="space-y-[9px]">
                              <TagField sectionKey="rfq_details" fieldKey="rfq_type" label="RFQ Type">
                              <QuotationFieldSelect
                                label="RFQ Type"
                                value={scope}
                                options={[
                                  { value: "item", label: "Item (Make)" },
                                  { value: "inventory", label: "Inventory" },
                                ]}
                                onChange={(val) => {
                                  setScope(val === "inventory" ? "inventory" : "item");
                                  setIsDirty(true);
                                }}
                              />
                              </TagField>
                              <TagField sectionKey="rfq_details" fieldKey="due_date" label="Due Date">
                              <QDatePicker
                                label="Due Date"
                                value={dueDate}
                                onChange={(val) => {
                                  setDueDate(val);
                                  setIsDirty(true);
                                }}
                              />
                              </TagField>
                            </div>
                            <div className="space-y-[9px]">
                              <QuotationTextField
                                id="rfq-number-field"
                                label="RFQ Number"
                                value={rfqNumber || "Auto-generated"}
                                locked
                              />
                              <TagField sectionKey="rfq_details" fieldKey="status" label="Status">
                              <QuotationFieldSelect
                                label="Status"
                                statusField
                                value={rfqRecordStatus}
                                options={[
                                  ...(!isHistoricView ? [{ value: "Draft", label: "Draft" }] : []),
                                  { value: "Sent", label: "Sent" },
                                  { value: "Answered", label: "Answered" },
                                  { value: "Closed", label: "Closed" },
                                ]}
                                onChange={(val) => {
                                  if (isHistoricView && val === "Draft") return;
                                  setRfqRecordStatus(val);
                                  setIsDirty(true);
                                }}
                              />
                              </TagField>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  </TagGate>

                  {/* 2. Sticky Summary Card (QuotationSummaryCard pattern) */}
                  <StickyWhenFits>
                    <TagGate sectionKey="rfq_items" label="Summary" id="rfq_items">
                    <div className="q-quotation-card q-quotation-card--flush space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <h2 className="q-card-title-lg">Summary</h2>
                          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                            <button
                              type="button"
                              onClick={() => setSummaryView("items")}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                                summaryView === "items"
                                  ? "bg-white text-slate-900 shadow-2xs"
                                  : "text-slate-500 hover:text-slate-800"
                              }`}
                            >
                              Items ({selectedItems.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setSummaryView("vendors")}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                                summaryView === "vendors"
                                  ? "bg-white text-slate-900 shadow-2xs"
                                  : "text-slate-500 hover:text-slate-800"
                              }`}
                            >
                              Vendors ({selectedVendors.length})
                            </button>
                          </div>
                        </div>
                        <div className="q-summary-actions flex flex-wrap items-center gap-3">
                          <div className="relative">
                            <SpotlightButton
                              type="button"
                              variant="secondary"
                              onClick={() => openRightPanel("add-vendors")}
                              className={`q-action-btn-secondary px-3 py-1 border rounded transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs ${
                                summaryView === "vendors"
                                  ? "bg-red-50 border-[#8B0000]/40 text-[#8B0000]"
                                  : "bg-[#F1F5F9] border-[#cbd5e1] text-[#334155] hover:bg-slate-200"
                              }`}
                            >
                              <Users className="w-3.5 h-3.5 text-slate-600" />
                              <span>Select Vendors</span>
                            </SpotlightButton>
                          </div>
                          <div className="relative">
                            <SpotlightButton
                              type="button"
                              variant="primary"
                              onClick={() => openRightPanel("add-items")}
                              className="q-action-btn-primary px-3 py-1 text-white bg-[#a00000] rounded hover:bg-[#8a0000] transition-colors shadow-2xs cursor-pointer flex items-center justify-center gap-1.5"
                            >
                              <Plus className="q-btn-plus w-3 h-3 shrink-0" />
                              <span>Add Item</span>
                            </SpotlightButton>
                          </div>
                        </div>
                      </div>

                      <div className="q-summary-table-wrap">
                        {summaryView === "vendors" ? (
                          selectedVendors.length === 0 ? (
                            <div className="q-summary-empty-bar">
                              No Vendors Selected
                            </div>
                          ) : (
                            <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                              <table className="w-full text-xs text-left">
                                <thead className="sticky top-0 z-10 bg-white border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                                  <tr>
                                    <th className="py-2.5 pl-6 pr-3">Vendor</th>
                                    <th className="py-2.5 px-2">Email</th>
                                    <th className="py-2.5 px-2">Contact</th>
                                    <th className="py-2.5 pl-2 pr-5 w-8"></th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {selectedVendors.map((v) => (
                                    <tr key={v.id} className="hover:bg-slate-50/80 transition-colors">
                                      <td className="py-2.5 pl-6 pr-3">
                                        <div className="flex items-center gap-2.5">
                                          <VendorAvatar logoUrl={v.profilePicture} name={v.vendorName} size="sm" />
                                          <div className="min-w-0">
                                            <div className="font-semibold text-slate-900 truncate max-w-[180px]">
                                              {v.vendorName}
                                            </div>
                                            <VendorTagPills vendor={v} className="mt-0.5" />
                                          </div>
                                        </div>
                                      </td>
                                      <td className="py-2.5 px-2 text-slate-600 truncate max-w-[180px]">
                                        {v.emailAddress || "—"}
                                      </td>
                                      <td className="py-2.5 px-2 text-slate-500 truncate max-w-[140px]">
                                        {v.pointOfContact || v.phoneNo || "—"}
                                      </td>
                                      <td className="py-2.5 pl-2 pr-5 text-right">
                                        <button
                                          type="button"
                                          onClick={() => handleToggleVendor(v)}
                                          className="q-row-delete p-1 rounded text-slate-400 hover:text-[#a00000] hover:bg-red-50 transition-colors inline-flex items-center justify-center cursor-pointer"
                                          title="Remove vendor"
                                        >
                                          <AnimatedTrash size={14} />
                                        </button>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )
                        ) : selectedItems.length === 0 ? (
                          <div className="q-summary-empty-bar">
                            No List Items Added
                          </div>
                        ) : (
                          <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                            <table className="w-full text-[13px] text-left">
                              <thead className="sticky top-0 z-10 bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                                <tr>
                                  <th className="py-2.5 pl-6 pr-2 w-8">#</th>
                                  <th className="py-2.5 px-3">List Item</th>
                                  <th className="py-2.5 px-2 w-24">Target £</th>
                                  <th className="py-2.5 px-2 w-24">Qty</th>
                                  <th className="py-2.5 px-2 w-32">Lead Time</th>
                                  <th className="py-2.5 px-2 text-right">Total</th>
                                  <th className="py-2.5 pl-2 pr-5 w-8"></th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {selectedItems.map((item, idx) => {
                                  const isSelected =
                                    rightPanel === "item-detail" && activeDetailItemId === item.itemId;
                                  const fileCount = rfqItemFiles(item).length;
                                  return (
                                    <tr
                                      key={item.itemId}
                                      onClick={() => {
                                        if (isSelected) {
                                          openRightPanel("overview", null);
                                        } else {
                                          openRightPanel("item-detail", item.itemId);
                                        }
                                      }}
                                      className={`cursor-pointer transition-colors ${
                                        isSelected
                                          ? "bg-[#8B0000] text-white"
                                          : "hover:bg-slate-50/80 text-slate-900"
                                      }`}
                                    >
                                      <td className={`py-3 pl-6 pr-2 font-semibold ${isSelected ? "text-white/90" : "text-slate-500"}`}>
                                        {idx + 1}
                                      </td>
                                      <td className="py-3 px-3">
                                        <div className={`font-semibold truncate max-w-[180px] ${isSelected ? "text-white" : "text-slate-900"}`}>
                                          {item.itemName}
                                        </div>
                                        <div className={`text-[11px] flex items-center gap-1.5 ${isSelected ? "text-white/80" : "text-slate-400"}`}>
                                          <span>{item.category || "General"}</span>
                                          {fileCount > 0 && (
                                            <span className="inline-flex items-center gap-0.5">
                                              · <Paperclip className="w-2.5 h-2.5" /> {fileCount}
                                            </span>
                                          )}
                                        </div>
                                      </td>
                                      <td className="py-3 px-2" onClick={(e) => e.stopPropagation()}>
                                        <input
                                          type="number"
                                          min={0}
                                          step="0.01"
                                          placeholder="Optional"
                                          value={item.targetPrice ?? ""}
                                          onChange={(e) => {
                                            const raw = e.target.value.trim();
                                            if (raw === "") {
                                              handleUpdateItemTargetPrice(item.itemId, null);
                                              return;
                                            }
                                            const parsed = parseFloat(raw);
                                            handleUpdateItemTargetPrice(
                                              item.itemId,
                                              Number.isFinite(parsed) ? parsed : null
                                            );
                                          }}
                                          className="w-20 px-2 py-1 border border-slate-200 rounded bg-white text-xs text-slate-900 outline-none focus:border-[#8B0000]"
                                        />
                                      </td>
                                      <td className="py-3 px-2" onClick={(e) => e.stopPropagation()}>
                                        <div className="flex items-center border border-slate-200 rounded bg-white w-20 text-slate-900">
                                          <button
                                            type="button"
                                            onClick={() => handleUpdateItemQty(item.itemId, item.qty - 1)}
                                            className="px-1.5 py-1 text-slate-500 hover:text-slate-900"
                                          >
                                            <Minus size={10} />
                                          </button>
                                          <input
                                            type="number"
                                            min={1}
                                            value={item.qty}
                                            onChange={(e) => handleUpdateItemQty(item.itemId, parseInt(e.target.value) || 1)}
                                            className="w-full text-center text-xs font-semibold text-slate-900 outline-none"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => handleUpdateItemQty(item.itemId, item.qty + 1)}
                                            className="px-1.5 py-1 text-slate-500 hover:text-slate-900"
                                          >
                                            <Plus size={10} />
                                          </button>
                                        </div>
                                      </td>
                                      <td className="py-3 px-2" onClick={(e) => e.stopPropagation()}>
                                        <AppSelect
                                          value={item.leadTime || ""}
                                          onChange={(e) => handleUpdateItemLeadTime(item.itemId, e.target.value)}
                                          className="w-28 px-2 py-1 border border-slate-200 rounded bg-white text-xs text-slate-800 outline-none focus:border-[#8B0000]"
                                        >
                                          <option value="">Lead time…</option>
                                          {LEAD_TIME_OPTIONS.map((opt) => (
                                            <option key={opt} value={opt}>{opt}</option>
                                          ))}
                                          {item.leadTime && !LEAD_TIME_OPTIONS.includes(item.leadTime) && (
                                            <option value={item.leadTime}>{item.leadTime}</option>
                                          )}
                                        </AppSelect>
                                      </td>
                                      <td className={`py-3 px-2 text-right font-semibold whitespace-nowrap ${isSelected ? "text-white" : "text-slate-900"}`}>
                                        {formatRfqMoney(item.total)}
                                      </td>
                                      <td className="py-3 pl-2 pr-5 text-right" onClick={(e) => e.stopPropagation()}>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setIsDirty(true);
                                            setSelectedItems((prev) => prev.filter((p) => p.itemId !== item.itemId));
                                          }}
                                          className={`q-row-delete p-1 rounded transition-colors inline-flex items-center justify-center cursor-pointer ${
                                            isSelected
                                              ? "q-row-delete--selected-row text-[#fecaca] hover:text-white hover:bg-white/15"
                                              : "text-slate-400 hover:text-[#a00000] hover:bg-red-50"
                                          }`}
                                          title="Remove item"
                                        >
                                          <AnimatedTrash size={14} />
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>

                      {summaryView === "items" && selectedItems.length > 0 && (
                        <div className="px-6 py-3 border-t border-slate-100 flex items-center justify-between text-xs">
                          <span className="text-slate-500 font-medium">
                            {selectedItems.length} {selectedItems.length === 1 ? "line" : "lines"}
                          </span>
                          <div className="flex items-center gap-4">
                            <span className="text-slate-500">
                              Est. Target Total:{" "}
                              <strong className="text-slate-900 font-bold">
                                {formatRfqMoney(rfqEstimatedTotal)}
                              </strong>
                            </span>
                          </div>
                        </div>
                      )}
                      {summaryView === "vendors" && selectedVendors.length > 0 && (
                        <div className="px-6 py-3 border-t border-slate-100 flex items-center justify-between text-xs">
                          <span className="text-slate-500 font-medium">
                            {selectedVendors.length} {selectedVendors.length === 1 ? "vendor" : "vendors"} in BCC
                          </span>
                          <button
                            type="button"
                            onClick={() => { setSelectedVendors([]); setIsDirty(true); }}
                            className="text-xs font-semibold text-slate-500 hover:text-red-700 transition-colors"
                          >
                            Clear vendors
                          </button>
                        </div>
                      )}
                    </div>
                    </TagGate>
                  </StickyWhenFits>
                </div>

                {/* RIGHT COLUMN: Quotation Right Rail */}
                <div ref={rightRailRef} className="q-quotation-right-rail min-w-0 scroll-mt-24">
                  {rightPanel === "add-items" && (
                    <TagGate sectionKey="rfq_items" label="Item" chipPlacement="none">
                    <div className="q-quotation-card q-catalog-item-card">
                      <div className="q-cat-header q-quotation-card__header bg-[#8B0000] flex items-center justify-between text-white gap-2">
                        <h2 className="q-card-title truncate">
                          Add {scope === "item" ? "Catalogue" : "Inventory"} Item
                        </h2>
                        <button
                          type="button"
                          onClick={() => setRightPanel("overview")}
                          className="q-cat-close p-1 rounded hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
                          aria-label="Close"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="q-cat-body p-3.5 sm:p-5 flex flex-col gap-[9px]">
                        <CatalogItemSearchField
                          itemName={draftCatalogItem?.itemName || ""}
                          selectedId={draftCatalogItem?.id ?? null}
                          items={scopedCatalogItems as any}
                          currencyCode="GBP"
                          quantity={draftQty}
                          emptyHint={`No matching ${scope === "item" ? "make" : "inventory"} items found.`}
                          onSelect={(item) => {
                            setDraftCatalogItem(item as unknown as CatalogItem);
                          }}
                          onClear={() => {
                            setDraftCatalogItem(null);
                            setDraftTargetPrice("");
                            setDraftLeadTime("");
                          }}
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-[9px]">
                          <QuotationTextField
                            id="rfq-draft-target-price"
                            label="Target Price (£)"
                            type="number"
                            value={draftTargetPrice}
                            disabled={!draftCatalogItem}
                            onChange={setDraftTargetPrice}
                          />
                          <QuotationTextField
                            id="rfq-draft-qty"
                            label="Qty"
                            type="number"
                            value={String(draftQty)}
                            disabled={!draftCatalogItem}
                            onChange={(val) => setDraftQty(Math.max(1, parseInt(val, 10) || 1))}
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-[9px]">
                          <QuotationFieldSelect
                            label="Lead Time"
                            value={draftLeadTime}
                            disabled={!draftCatalogItem}
                            placeholder="Select lead time"
                            options={LEAD_TIME_OPTIONS.map((opt) => ({ value: opt, label: opt }))}
                            onChange={setDraftLeadTime}
                          />
                          <QuotationTextField
                            id="rfq-draft-stock"
                            label="In Stock"
                            value={
                              draftCatalogItem
                                ? `${draftCatalogItem.inventory?.quantityOnHand || 0} pcs`
                                : "—"
                            }
                            locked
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-[9px]">
                          <QuotationTextField
                            id="rfq-draft-category"
                            label="Category"
                            value={draftCatalogItem?.speciality || "—"}
                            locked
                          />
                          <QuotationTextField
                            id="rfq-draft-uom"
                            label="UOM"
                            value={draftCatalogItem?.unit_of_measure || "EA"}
                            locked
                          />
                        </div>

                        <QuotationItemAttachmentsField
                          files={draftItemFiles}
                          uploading={uploadingDraftItemFiles}
                          optional
                          onUpload={handleUploadDraftItemFiles}
                          onRemove={(idx) =>
                            setDraftItemFiles((prev) => prev.filter((_, i) => i !== idx))
                          }
                        />

                        <button
                          type="button"
                          disabled={!draftCatalogItem}
                          onClick={handleAddDraftItemToRfq}
                          className="mt-2 w-full h-10 rounded-lg text-xs font-bold text-white bg-[#8B0000] hover:bg-[#730000] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        >
                          Add to RFQ
                        </button>
                      </div>
                    </div>
                    </TagGate>
                  )}

                  {rightPanel === "add-vendors" && (
                    <TagGate sectionKey="rfq_vendors" label="Vendors" chipPlacement="none">
                    <div className="q-quotation-card q-catalog-item-card">
                      <div className="q-cat-header q-quotation-card__header bg-[#8B0000] flex items-center justify-between text-white gap-2">
                        <h2 className="q-card-title truncate">Select Vendors</h2>
                        <button
                          type="button"
                          onClick={() => setRightPanel("overview")}
                          className="q-cat-close p-1 rounded hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
                          aria-label="Close"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="q-cat-body p-3.5 sm:p-5 space-y-3">
                        <div className="relative" ref={vendorTagFilterRef}>
                          <Tags className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400 z-10 pointer-events-none" />
                          <div
                            className="flex flex-wrap items-center gap-1.5 min-h-[38px] w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                            onClick={() => setVendorTagSuggestOpen(true)}
                          >
                            {vendorFilterTags.map((tag, idx) => (
                              <span
                                key={`${normalizeVendorTagKey(tag)}-${idx}`}
                                className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-50 text-red-800 border border-red-200 rounded text-[11px] font-semibold"
                              >
                                {tag}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removeVendorFilterTag(idx);
                                  }}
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
                              placeholder={vendorFilterTags.length ? "Add tag…" : "Filter by tag…"}
                              className="flex-1 min-w-[100px] bg-transparent border-none outline-none text-xs text-slate-900 placeholder:text-slate-400"
                            />
                          </div>
                          {vendorTagSuggestOpen && (vendorTagSuggestions.length > 0 || vendorTagDraft.trim()) && (
                            <div className="absolute top-full left-0 right-0 mt-1 z-50 bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden max-h-40 overflow-y-auto">
                              {vendorTagSuggestions.map((tag) => (
                                <button
                                  key={normalizeVendorTagKey(tag)}
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => addVendorFilterTag(tag)}
                                  className="w-full text-left px-3 py-1.5 text-xs text-slate-800 hover:bg-slate-50 border-b border-slate-50 last:border-0"
                                >
                                  {tag}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-3">
                          <div className="relative flex-1">
                            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                              type="text"
                              placeholder="Search name, email, contact…"
                              value={vendorSearch}
                              onChange={(e) => setVendorSearch(e.target.value)}
                              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#8B0000]"
                            />
                          </div>
                          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 shrink-0 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={
                                pageVendors.length > 0 &&
                                pageVendors.every((v) => selectedVendors.some((s) => s.id === v.id))
                              }
                              onChange={handleToggleVendorSelectionForPage}
                              className="w-3.5 h-3.5 text-[#8B0000] rounded border-slate-300"
                            />
                            Select page
                          </label>
                        </div>

                        <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto border border-slate-100 rounded-lg">
                          {pageVendors.map((vendor) => {
                            const selected = selectedVendors.find((s) => s.id === vendor.id);
                            const speciality = vendorSpecialityLabel(vendor.speciality);
                            return (
                              <div
                                key={vendor.id}
                                onClick={() => handleToggleVendor(vendor)}
                                className={`flex items-start gap-3 px-3.5 py-2.5 cursor-pointer transition-colors ${
                                  selected ? "bg-red-50/40" : "hover:bg-slate-50"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={!!selected}
                                  onChange={() => handleToggleVendor(vendor)}
                                  onClick={(e) => e.stopPropagation()}
                                  className="mt-1 w-3.5 h-3.5 text-[#8B0000] rounded border-slate-300 shrink-0"
                                />
                                <VendorAvatar logoUrl={vendor.profilePicture} name={vendor.vendorName} size="sm" />
                                <div className="min-w-0 flex-1">
                                  <p className="font-semibold text-xs text-slate-900 truncate">{vendor.vendorName}</p>
                                  <p className="text-[11px] text-slate-500 truncate">
                                    {vendor.emailAddress || "N/A"} · {vendor.pointOfContact || vendor.phoneNo || "N/A"}
                                  </p>
                                  <div className="flex items-center gap-1 flex-wrap mt-1">
                                    {speciality && (
                                      <span className="px-1.5 py-0.5 bg-blue-50 text-blue-600 rounded text-[10px] font-semibold">
                                        {speciality}
                                      </span>
                                    )}
                                    <VendorTagPills vendor={vendor} />
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                          {pageVendors.length === 0 && (
                            <p className="py-8 text-center text-xs text-slate-400">No vendors found.</p>
                          )}
                        </div>

                        {filteredVendors.length > VENDORS_PER_PAGE && (
                          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                            <span>Showing {pageVendors.length} of {filteredVendors.length}</span>
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setVendorPage((prev) => Math.max(1, prev - 1))}
                                disabled={vendorPage === 1}
                                className="px-2.5 py-1 rounded border border-slate-200 bg-white font-semibold disabled:opacity-50"
                              >
                                Prev
                              </button>
                              <span>{vendorPage} / {totalVendorPages}</span>
                              <button
                                type="button"
                                onClick={() => setVendorPage((prev) => Math.min(totalVendorPages, prev + 1))}
                                disabled={vendorPage === totalVendorPages}
                                className="px-2.5 py-1 rounded border border-slate-200 bg-white font-semibold disabled:opacity-50"
                              >
                                Next
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                    </TagGate>
                  )}

                  {rightPanel === "item-detail" && activeDetailItem && (
                    <TagGate sectionKey="rfq_items" label="Item" chipPlacement="none">
                    <RfqItemDrawingsPanel
                      inspectorOnly
                      selectedItemId={activeDetailItem.itemId}
                      onClose={() => openRightPanel("overview", null)}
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
                    </TagGate>
                  )}

                  {rightPanel === "overview" && (
                    <div className="space-y-6 q-quotation-right-stack--enter">
                      {/* Vendors (BCC) Card */}
                      <TagGate sectionKey="rfq_vendors" label="Vendors" id="rfq_vendors">
                      <div className="q-quotation-card">
                        <QuotationCollapsibleCardHeader
                          collapsed={vendorsCollapsed}
                          onToggle={() => setVendorsCollapsed((v) => !v)}
                          ariaLabel={vendorsCollapsed ? "Expand vendors" : "Collapse vendors"}
                        >
                          <h2 className="q-card-title">Vendors ({selectedVendors.length})</h2>
                        </QuotationCollapsibleCardHeader>

                        <div className={`q-quotation-card__body-wrap ${vendorsCollapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}>
                          <div className="q-quotation-card__body-inner">
                            <div className="q-quotation-card__body space-y-3">
                              {selectedVendors.length === 0 ? (
                                <p className="text-xs text-slate-500">
                                  No vendors selected.{" "}
                                  <button
                                    type="button"
                                    onClick={() => openRightPanel("add-vendors")}
                                    className="font-semibold text-[#8B0000] hover:underline"
                                  >
                                    Select vendors
                                  </button>
                                </p>
                              ) : (
                                <>
                                  <ul className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                                    {selectedVendors.map((v) => (
                                      <li key={v.id} className="flex items-center gap-3 py-2">
                                        <VendorAvatar logoUrl={v.profilePicture} name={v.vendorName} size="sm" />
                                        <div className="flex-1 min-w-0">
                                          <div className="font-semibold text-xs text-slate-900 truncate">{v.vendorName}</div>
                                          <div className="text-[11px] text-slate-500 truncate">{v.emailAddress || "—"}</div>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => handleToggleVendor(v)}
                                          className="p-1 text-slate-400 hover:text-red-600"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </li>
                                    ))}
                                  </ul>
                                  <button
                                    type="button"
                                    onClick={() => openRightPanel("add-vendors")}
                                    className="text-xs font-semibold text-[#8B0000] hover:underline"
                                  >
                                    + Add / Edit Vendors
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                      </TagGate>

                      {/* File Attachments Card (Quotation-style dropzone + item drawings) */}
                      <TagGate sectionKey="rfq_attachments" label="File Attachments" id="rfq_attachments">
                      <div className="q-quotation-card">
                        <QuotationCollapsibleCardHeader
                          collapsed={drawingsCollapsed}
                          onToggle={() => setDrawingsCollapsed((v) => !v)}
                          ariaLabel={drawingsCollapsed ? "Expand attachments" : "Collapse attachments"}
                        >
                          <h2 className="q-card-title">File Attachments</h2>
                        </QuotationCollapsibleCardHeader>

                        <div className={`q-quotation-card__body-wrap ${drawingsCollapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}>
                          <div className="q-quotation-card__body-inner">
                            <div className="q-quotation-card__body space-y-4">
                              <QuotationItemAttachmentsField
                                files={legacyAttachments.map((f) => ({ name: f.name, path: f.path }))}
                                uploading={uploadingRfqFiles}
                                optional
                                onUpload={handleUploadLegacyFiles}
                                onRemove={(idx) => {
                                  setLegacyAttachments((prev) => prev.filter((_, i) => i !== idx));
                                  setIsDirty(true);
                                }}
                              />
                              {shareableFiles.length > 0 && (
                                <div className="pt-2 border-t border-slate-100">
                                  <p className="text-[11px] font-semibold text-slate-500 mb-2">
                                    Included in RFQ Email ({selectedAttachments.length}/{shareableFiles.length})
                                  </p>
                                  <ul className="divide-y divide-slate-100 max-h-44 overflow-y-auto">
                                    {shareableFiles.map((f) => {
                                      const isChecked = selectedAttachments.includes(f.path);
                                      return (
                                        <li key={f.path} className="flex items-center gap-2 py-1.5">
                                          <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                          <a
                                            href={f.path.startsWith("/") ? f.path : `/${f.path}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="flex-1 text-xs font-semibold text-[#8B0000] hover:underline truncate"
                                          >
                                            {f.name || f.path.split("/").pop()}
                                          </a>
                                          <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 shrink-0 cursor-pointer">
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
                                              className="w-3.5 h-3.5 text-[#8B0000] rounded border-slate-300"
                                            />
                                            {isHistoricView ? "Resend" : "Send"}
                                          </label>
                                        </li>
                                      );
                                    })}
                                  </ul>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                      </TagGate>

                      {/* Internal Notes Card (reused directly from Quotation) */}
                      <TagGate sectionKey="rfq_notes" label="Internal Notes" id="rfq_notes">
                      <QuotationInternalNoteCard
                        note={internalNotes}
                        defaultCollapsed
                        onNoteChange={(newNote) => {
                          setInternalNotes(newNote);
                          setIsDirty(true);
                        }}
                      />
                      </TagGate>

                      {/* Email Preview Card */}
                      <TagGate sectionKey="rfq_email" label="Email RFQ">
                      <div className="q-quotation-card">
                        <QuotationCollapsibleCardHeader
                          collapsed={emailPreviewCollapsed}
                          onToggle={() => setEmailPreviewCollapsed((v) => !v)}
                          ariaLabel={emailPreviewCollapsed ? "Expand email preview" : "Collapse email preview"}
                        >
                          <h2 className="q-card-title">Email Preview</h2>
                        </QuotationCollapsibleCardHeader>

                        <div className={`q-quotation-card__body-wrap ${emailPreviewCollapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}>
                          <div className="q-quotation-card__body-inner">
                            <div className="q-quotation-card__body space-y-2 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-slate-900 truncate">{emailSubject}</span>
                                <button
                                  type="button"
                                  onClick={() => setActiveTab("email")}
                                  className="text-xs font-semibold text-[#8B0000] hover:underline shrink-0"
                                >
                                  Open Email Editor
                                </button>
                              </div>
                              <pre className="p-2.5 rounded bg-slate-50 border border-slate-100 text-[11px] text-slate-700 whitespace-pre-wrap font-sans max-h-40 overflow-y-auto">
                                {emailBody}
                              </pre>
                            </div>
                          </div>
                        </div>
                      </div>
                      </TagGate>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === "email" && (
              <TagGate sectionKey="rfq_email" label="Email RFQ" id="rfq_email">
              <div className="q-qe">
                <header className="q-qe__head">
                  <div className="q-qe__head-copy">
                    <h2 className="q-qe__title">Email RFQ</h2>
                    <p className="q-qe__sub">
                      Send {rfqNumber || "this RFQ"} to {selectedVendors.length} selected vendor(s) via BCC with attached drawings
                    </p>
                  </div>
                  <div className="q-qe__actions">
                    <button
                      type="button"
                      className="q-qe__link-btn"
                      onClick={() => setActiveTab("details")}
                    >
                      <ArrowLeft size={14} aria-hidden /> Back to Details
                    </button>
                    <button
                      type="button"
                      className="q-qe__btn q-qe__btn--ghost"
                      onClick={() => setActiveTab("details")}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="q-qe__btn q-qe__btn--primary"
                      onClick={isHistoricView ? handleResendClick : handleSendClick}
                      disabled={loading}
                    >
                      {loading ? "Sending…" : isHistoricView ? "Resend Email" : "Send Email"}
                    </button>
                  </div>
                </header>

                <div className="q-qe__grid">
                  <section className="q-qe__card q-qe__compose">
                    <div className="q-qe__fbox">
                      <label className="q-qe__flabel" htmlFor="rfq-email-to">
                        To
                      </label>
                      <input
                        id="rfq-email-to"
                        type="email"
                        value="confidential-rfq@strategic.ampracore.com"
                        readOnly
                        className="q-qe__finput text-slate-600"
                      />
                    </div>

                    <div className="q-qe__fbox">
                      <label className="q-qe__flabel" htmlFor="rfq-email-bcc">
                        Bcc ({selectedVendors.length})
                      </label>
                      <input
                        id="rfq-email-bcc"
                        type="text"
                        value={
                          selectedVendors.length > 0
                            ? selectedVendors.map((v) => v.emailAddress || v.vendorName).join(", ")
                            : "No vendors selected"
                        }
                        readOnly
                        className="q-qe__finput text-slate-600"
                      />
                    </div>

                    <div className="q-qe__fbox">
                      <label className="q-qe__flabel" htmlFor="rfq-email-subject">
                        Subject
                      </label>
                      <input
                        id="rfq-email-subject"
                        type="text"
                        value={emailSubject}
                        onChange={(e) => setEmailSubject(e.target.value)}
                        className="q-qe__finput"
                      />
                    </div>

                    <div className="q-qe__editor">
                      <CommentInput
                        value={emailBodyHtml}
                        onChange={handleEmailHtmlChange}
                        onPost={() => undefined}
                        placeholder="Add a message for your vendors..."
                        hideSubmit
                        hideHint
                        variant="embedded"
                        tools={{
                          bold: true,
                          italic: true,
                          underline: true,
                          attachFile: false,
                          image: false,
                          emoji: false,
                          mention: false,
                        }}
                        mentions={[]}
                      />
                    </div>
                  </section>

                  <aside className="q-qe__side">
                    <section className="q-qe__card">
                      <h3 className="q-qe__card-title">File Attachments</h3>
                      <input
                        ref={emailUploadRef}
                        type="file"
                        multiple
                        accept={TRANSACTION_ATTACHMENT_ACCEPT}
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files?.length) void handleUploadLegacyFiles(e.target.files);
                          e.target.value = "";
                        }}
                      />
                      <div className="q-qe__upload-row">
                        <button
                          type="button"
                          className="q-qe__upload-input"
                          onClick={() => emailUploadRef.current?.click()}
                          disabled={uploadingRfqFiles}
                        >
                          <span>{uploadingRfqFiles ? "Uploading…" : "Upload a file"}</span>
                          <Upload size={14} aria-hidden />
                        </button>
                        <button
                          type="button"
                          className="q-qe__plus"
                          aria-label="Add files"
                          onClick={() => emailUploadRef.current?.click()}
                          disabled={uploadingRfqFiles}
                        >
                          <Plus size={16} aria-hidden />
                        </button>
                      </div>

                      {legacyAttachments.length > 0 ? (
                        <div className="q-qe__tiles">
                          {legacyAttachments.map((f, idx) => (
                            <div key={f.path} className="q-qe__tile">
                              <button
                                type="button"
                                className="q-qe__tile-remove"
                                aria-label={`Remove ${f.name || f.path}`}
                                onClick={() => {
                                  setLegacyAttachments((prev) => prev.filter((_, i) => i !== idx));
                                  setIsDirty(true);
                                }}
                              >
                                <X size={12} aria-hidden />
                              </button>
                              <button
                                type="button"
                                className="q-qe__tile-thumb"
                                onClick={() =>
                                  window.open(
                                    f.path.startsWith("/") ? f.path : `/${f.path}`,
                                    "_blank",
                                    "noopener,noreferrer"
                                  )
                                }
                              >
                                <ExternalLink size={16} aria-hidden />
                              </button>
                              <span className="q-qe__tile-name" title={f.name || f.path}>
                                {f.name || f.path.split("/").pop()}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </section>

                    <section className="q-qe__card">
                      <h3 className="q-qe__card-title">Attachments from related records</h3>
                      <div className="q-qe__table" role="table">
                        <div className="q-qe__tr q-qe__tr--head" role="row">
                          <span role="columnheader">Type</span>
                          <span role="columnheader">Document</span>
                          <span role="columnheader" aria-hidden />
                        </div>

                        {shareableFiles.length === 0 ? (
                          <div className="py-4 text-xs text-slate-400 text-center">
                            No drawings or files attached
                          </div>
                        ) : (
                          shareableFiles.map((f) => {
                            const isChecked = selectedAttachments.includes(f.path);
                            const label = f.name || f.path.split("/").pop() || f.path;
                            return (
                              <div key={f.path} className="q-qe__tr" role="row">
                                <span className="q-qe__type">Drawing</span>
                                <span className="q-qe__doc" title={label}>
                                  {label}
                                </span>
                                <span className="q-qe__row-actions">
                                  <button
                                    type="button"
                                    className="q-qe__open"
                                    aria-label={`Open ${label}`}
                                    onClick={() =>
                                      window.open(
                                        f.path.startsWith("/") ? f.path : `/${f.path}`,
                                        "_blank",
                                        "noopener,noreferrer"
                                      )
                                    }
                                  >
                                    <ExternalLink size={13} aria-hidden />
                                  </button>
                                  <Switch
                                    size="small"
                                    checked={isChecked}
                                    aria-label={`Attach ${label}`}
                                    onChange={(on) => {
                                      if (!on) dismissedAttachmentPaths.current.add(f.path);
                                      else dismissedAttachmentPaths.current.delete(f.path);
                                      setSelectedAttachments((prev) =>
                                        on
                                          ? Array.from(new Set([...prev, f.path]))
                                          : prev.filter((p) => p !== f.path)
                                      );
                                    }}
                                  />
                                </span>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </section>

                    {isEdit && emailDispatchLog.length > 0 && (
                      <section className="q-qe__card">
                        <h3 className="q-qe__card-title">Email Dispatch Log</h3>
                        <ul className="divide-y divide-slate-100 max-h-40 overflow-y-auto">
                          {emailDispatchLog.map((entry) => (
                            <li key={entry.id} className="py-2 text-xs">
                              <span
                                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full mr-2 ${
                                  entry.action === "email_resent"
                                    ? "bg-amber-100 text-amber-900"
                                    : "bg-blue-100 text-blue-900"
                                }`}
                              >
                                {entry.action === "email_resent" ? "Resent" : "Sent"}
                              </span>
                              <span className="text-slate-500">
                                {entry.updatedAt
                                  ? new Date(entry.updatedAt).toLocaleString("en-GB", {
                                      day: "2-digit",
                                      month: "short",
                                      year: "numeric",
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })
                                  : "—"}
                              </span>
                              <p className="text-slate-700 mt-1">{entry.summary || "RFQ email dispatched."}</p>
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}
                  </aside>
                </div>
              </div>
              </TagGate>
            )}
          </div>
        </form>
      </QuotationDesignProvider>
      </TagGateProvider>
      {isEdit && id && (
        <RfqEditHistoryDrawer
          open={showEditHistory}
          rfqId={Number(id)}
          onClose={() => setShowEditHistory(false)}
          onRestoreDraft={(snap) => {
            setScope(snap.scope === "inventory" ? "inventory" : "item");
            const restoredStatus = normalizeRfqStatus(snap.status);
            if (!(isHistoricView && restoredStatus === "Draft")) {
              setRfqRecordStatus(restoredStatus);
            }
            setDueDate(snap.dueDate || "");
            setSelectedItems(Array.isArray(snap.items) ? snap.items : []);
            const vendorList = Array.isArray(snap.vendors) ? snap.vendors : [];
            const resolvedVendors = vendorList
              .map((v: any) =>
                typeof v === "object" && v?.id
                  ? v
                  : allVendors.find((av) => av.id === Number(v))
              )
              .filter(Boolean) as Vendor[];
            setSelectedVendors(resolvedVendors);
            setInternalNotes(snap.internalNotes || "");
            setLegacyAttachments(Array.isArray(snap.attachments) ? snap.attachments : []);
            if (snap.subject != null) setEmailSubject(snap.subject);
            if (snap.message != null) setEmailBody(snap.message);
            setIsDirty(true);
            return true;
          }}
        />
      )}
    </DashboardLayout>
  );
};
