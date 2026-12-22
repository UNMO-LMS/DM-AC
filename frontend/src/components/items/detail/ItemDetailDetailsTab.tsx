import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Box, Clock, Loader2, Users } from "lucide-react";
import toast from "react-hot-toast";
import { api } from "../../../lib/api";
import {
  buildItemAttachmentUploadFormData,
  normalizeUploadResponsePath,
} from "../../../lib/itemUploadFormData";
import { itemService } from "../../../api/itemService";
import { inventoryV2GroupService } from "../../../api/inventoryV2GroupService";
import {
  isCatalogPhotoCoverPath,
  catalogItemMediaFiles,
  mergeItemImageIntoDocumentFiles,
  normalizeUploadPath,
  resolveItemSummaryPreview,
} from "../../../lib/itemDetailUtils";
import { stripTemporaryCatalogBoilerplate } from "../../../lib/temporaryCatalogItemNotes";

function internalNotesForForm(item: { description?: string | null; status?: string | null }) {
  const raw = String(item.description || "");
  if (String(item.status || "").trim() === "Active") {
    return stripTemporaryCatalogBoilerplate(raw);
  }
  return raw;
}
import { PdfThumbnail } from "../../shared/PdfThumbnail";
import { getPublicItemDetailUrl } from "../../../lib/publicAppUrl";
import {
  ASSEMBLIES_COMPONENT_CATEGORY,
  CONSUMABLES_HARDWARE_CATEGORY,
  CONSUMABLES_HARDWARE_GROUPS,
  INVENTORY_CATEGORIES,
  ITEM_TYPES_ALL,
  ITEM_TYPES_BUY,
  ITEM_TYPES_INVENTORY,
  RAW_MATERIAL_CATEGORY,
  RAW_MATERIAL_FORMS,
  TOOLING_CATEGORY,
  TOOLING_SUBTYPES,
  type CatalogItem,
} from "../../../types/item.types";

function resolvePresetOrOther(
  stored: string | null | undefined,
  presets: readonly string[]
): { select: string; other: string } {
  const value = (stored || "").trim();
  if (!value) return { select: "", other: "" };
  if (presets.includes(value) && value !== "Other") return { select: value, other: "" };
  return { select: "Other", other: value };
}
import { Card } from "../../ui/Card";
import { QuotationDocuments } from "../../../pages/quotations/QuotationDocuments";
import type { QuotationFile } from "../../../pages/quotations/QuotationDocuments";
import { ItemLinkedCustomersDirectory } from "../ItemLinkedCustomersDirectory";
import { AuthenticatedImagePreview } from "../../shared/AuthenticatedImagePreview";
import { AttachmentPreview } from "../../shared/AttachmentPreview";
import { InventoryV2DetailsSummarySection } from "../../../pages/inventory-v2/components/InventoryV2DetailsSummarySection";
import { InventoryV2DetailsSizesSection } from "../../../pages/inventory-v2/components/InventoryV2DetailsSizesSection";
import {
  gradeMediaAnchorParentId,
  isInventoryV2RawMaterialGroupParent,
  pickGradeCoverImage,
} from "../../../lib/inventoryV2GradeCatalog";
import { InventoryV2DetailsDocumentsSection } from "../../../pages/inventory-v2/components/InventoryV2DetailsDocumentsSection";
import { InventoryV2DetailsLinkedVendorsSection } from "../../../pages/inventory-v2/components/InventoryV2DetailsLinkedVendorsSection";
import { preventWheelOnNumberInput } from "../../../pages/inventory-v2/inventoryV2Ui";
import { ItemsCatalogDetailsSummarySection } from "../ItemsCatalogDetailsSummarySection";
import { ItemsCatalogDetailsLinkedCustomersSection } from "../ItemsCatalogDetailsLinkedCustomersSection";

interface Props {
  item: CatalogItem;
  onItemUpdated?: () => void;
  /** Inventory 2 details — Figma summary layout only (other sections added separately). */
  variant?: "default" | "inventory-v2" | "items-v2";
  ageInDays?: number;
  onV2GroupDeleted?: () => void;
}

function defaultAgeYearsFromItem(createdAt?: string | null, ageInDays = 0): string {
  if (createdAt) {
    const created = new Date(createdAt).getTime();
    if (Number.isFinite(created)) {
      return String(
        Math.max(0, Math.floor((Date.now() - created) / (365.25 * 24 * 60 * 60 * 1000)))
      );
    }
  }
  return String(Math.max(0, Math.floor(ageInDays / 365)));
}

const toQuotationFiles = (raw: CatalogItem["attachments"] | string | null | undefined): QuotationFile[] => {
  if (!raw) return [];
  let list: any[] = [];
  if (Array.isArray(raw)) list = raw;
  else if (typeof raw === "string") {
    const s = raw.trim();
    try {
      if (s.startsWith("[") || s.startsWith("{")) {
        const parsed = JSON.parse(s);
        if (Array.isArray(parsed)) list = parsed;
        else list = [parsed];
      } else if (s.includes(",")) {
        list = s.split(",").map((x) => x.trim()).filter(Boolean);
      } else if (s) {
        list = [s];
      }
    } catch {
      list = [s];
    }
  } else {
    return [];
  }

  const seenKeys = new Set<string>();
  const seenBasenames = new Set<string>();

  return list
    .map((a) => {
      if (typeof a === "string") {
        let path = a.trim().replace(/\\/g, "/");
        if (!path.startsWith("http") && !path.startsWith("/")) path = `/${path}`;
        return { name: path.split("/").pop() || path, path };
      }
      const rawPath = (a?.path || a?.filePath || "").toString().trim();
      if (!rawPath) return null;
      let path = rawPath.replace(/\\/g, "/");
      if (!path.startsWith("http") && !path.startsWith("/")) path = `/${path}`;
      return { name: a?.name || a?.fileName || path.split("/").pop() || "file", path };
    })
    .filter((f): f is QuotationFile => Boolean(f?.path))
    .filter((f) => {
      const key = f.path.toLowerCase();
      const base = (f.name || f.path.split("/").pop() || "").toLowerCase();
      if (seenKeys.has(key) || (base && seenBasenames.has(base))) return false;
      seenKeys.add(key);
      if (base) seenBasenames.add(base);
      return true;
    });
};

export const ItemDetailDetailsTab: React.FC<Props> = ({
  item,
  onItemUpdated,
  variant = "default",
  ageInDays = 0,
  onV2GroupDeleted,
}) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [isSaving, setIsSaving] = useState(false);
  const buildDocumentFiles = (attachments: CatalogItem["attachments"], cover?: string | null) =>
    variant === "inventory-v2"
      ? toQuotationFiles(attachments)
      : mergeItemImageIntoDocumentFiles(toQuotationFiles(attachments), cover);

  const [files, setFiles] = useState<QuotationFile[]>(() => buildDocumentFiles(item.attachments, item.itemImage));
  const initialGroup = resolvePresetOrOther(item.inventory_group, CONSUMABLES_HARDWARE_GROUPS);
  const initialSubtype = resolvePresetOrOther(item.tooling_subtype, TOOLING_SUBTYPES);
  const [formData, setFormData] = useState({
    itemName: item.itemName || "",
    itemTitle: item.itemTitle || "",
    itemSubtitle: item.itemSubtitle || "",
    location: item.location || "",
    revision: item.revision || "",
    description: internalNotesForForm(item),
    item_type: item.item_type || "Buy Only",
    inventory_category: item.inventory_category || "",
    inventory_group: initialGroup.select,
    tool_id: item.tool_id || "",
    tooling_subtype: initialSubtype.select,
    tooling_diameter: item.tooling_diameter != null ? String(item.tooling_diameter) : "",
    tooling_length: item.tooling_length != null ? String(item.tooling_length) : "",
    tooling_radius: item.tooling_radius != null ? String(item.tooling_radius) : "",
    tooling_regrindable: item.tooling_regrindable ? "true" : "false",
    consumables_reorderable: item.consumables_reorderable ? "true" : "false",
    material_form: item.material_form || "",
    material_grade: item.material_grade || "",
    outer_diameter: item.outer_diameter != null ? String(item.outer_diameter) : "",
    inner_diameter: item.inner_diameter != null ? String(item.inner_diameter) : "",
    stock_length: item.stock_length != null ? String(item.stock_length) : "",
    section_profile: item.section_profile != null ? String(item.section_profile) : "",
    tags: item.tags ? item.tags.join(", ") : "",
    material: item.material || "",
    grade: item.grade || "",
    shape: item.shape || "",
    thickness: item.thickness || "",
    height: item.height || "",
    length: item.length || "",
    width: item.width || "",
    unit_of_measure: item.unit_of_measure || "",
    minStockOnHand: item.minStockOnHand?.toString() || "",
    ageYears: defaultAgeYearsFromItem(item.createdAt, ageInDays),
  });
  const [inventoryGroupOther, setInventoryGroupOther] = useState(initialGroup.other);
  const [toolingSubtypeOther, setToolingSubtypeOther] = useState(initialSubtype.other);

  const [hasChanges, setHasChanges] = useState(false);
  const [itemImage, setItemImage] = useState<string | null>(
    () =>
      String(item.v2GradeHub?.gradeCoverImage || "").trim() ||
      item.itemImage ||
      null
  );
  const [uploadingImage, setUploadingImage] = useState(false);
  const [gradeMediaParentId, setGradeMediaParentId] = useState<number | null>(null);
  const [gradeParentIds, setGradeParentIds] = useState<number[]>([]);
  const [activeSizesParentId, setActiveSizesParentId] = useState(item.id);
  const [activeMaterialForm, setActiveMaterialForm] = useState(
    String(item.material_form || "")
  );

  useEffect(() => {
    const group = resolvePresetOrOther(item.inventory_group, CONSUMABLES_HARDWARE_GROUPS);
    const subtype = resolvePresetOrOther(item.tooling_subtype, TOOLING_SUBTYPES);
    const parentId = item.parentItemId ?? item.parent_item_id;
    const isV2SizeChild =
      variant === "inventory-v2" && Boolean(parentId) && !(item.isGroup ?? item.is_group);
    const isGradeHubParent =
      variant === "inventory-v2" && isInventoryV2RawMaterialGroupParent(item);
    if (!isV2SizeChild && !isGradeHubParent) {
      setFiles(buildDocumentFiles(item.attachments, item.itemImage));
      setItemImage(item.itemImage || null);
    }
    setFormData({
      itemName: item.itemName || "",
      itemTitle: item.itemTitle || "",
      itemSubtitle: item.itemSubtitle || "",
      location: item.location || "",
      revision: item.revision || "",
      description: internalNotesForForm(item),
      item_type: item.item_type || "Buy Only",
      inventory_category: item.inventory_category || "",
      inventory_group: group.select,
      tool_id: item.tool_id || "",
      tooling_subtype: subtype.select,
      tooling_diameter: item.tooling_diameter != null ? String(item.tooling_diameter) : "",
      tooling_length: item.tooling_length != null ? String(item.tooling_length) : "",
      tooling_radius: item.tooling_radius != null ? String(item.tooling_radius) : "",
      tooling_regrindable: item.tooling_regrindable ? "true" : "false",
      consumables_reorderable: item.consumables_reorderable ? "true" : "false",
      material_form: item.material_form || "",
      material_grade: item.material_grade || "",
      outer_diameter: item.outer_diameter != null ? String(item.outer_diameter) : "",
      inner_diameter: item.inner_diameter != null ? String(item.inner_diameter) : "",
      stock_length: item.stock_length != null ? String(item.stock_length) : "",
      section_profile: item.section_profile != null ? String(item.section_profile) : "",
      tags: item.tags ? item.tags.join(", ") : "",
      material: item.material || "",
      grade: item.grade || "",
      shape: item.shape || "",
      thickness: item.thickness || "",
      height: item.height || "",
      length: item.length || "",
      width: item.width || "",
      unit_of_measure: item.unit_of_measure || "",
      minStockOnHand: item.minStockOnHand?.toString() || item.minimum_stock_level?.toString() || "",
      ageYears: defaultAgeYearsFromItem(item.createdAt, ageInDays),
    });
    setInventoryGroupOther(group.other);
    setToolingSubtypeOther(subtype.other);
    setHasChanges(false);
  }, [item.id, item.attachments, item.itemImage, item.itemName, item.itemSubtitle, item.description, item.location, item.revision, item.inventory_category, item.inventory_group, item.material_form, item.material_grade, item.outer_diameter, item.inner_diameter, item.stock_length, item.section_profile, item.tool_id, item.tooling_subtype, item.consumables_reorderable, item.tooling_regrindable, item.height, item.length, item.width, item.createdAt, ageInDays, variant, item.parentItemId, item.parent_item_id, item.isGroup, item.is_group]);

  // QR Code Generation State
  const [qrGenerated, setQrGenerated] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`itemQrGenerated:${item.id}`) === "true";
    } catch {
      return false;
    }
  });
  const [qrTimestamp, setQrTimestamp] = useState<number>(Date.now());
  const [secondsLeft, setSecondsLeft] = useState<number>(60);

  const qrCodeRef = useRef<HTMLDivElement>(null);
  const isManualRefreshRef = useRef(false);

  const generateQrCodeMarkup = (tsToUse?: number) => {
    if (!(window as any).QRCode) {
      console.warn("QR library not loaded yet.");
      return;
    }
    const currentTs = tsToUse ?? qrTimestamp;
    const linkKind =
      variant === "inventory-v2"
        ? "inventory-v2"
        : variant === "items-v2"
          ? "items-v2"
          : "items";
    const detailUrl = getPublicItemDetailUrl(item.id, { kind: linkKind, t: String(currentTs) });
    if (qrCodeRef.current) {
      qrCodeRef.current.innerHTML = "";
      new (window as any).QRCode(qrCodeRef.current, {
        text: detailUrl,
        width: 130,
        height: 130,
        colorDark: "#1F192F",
        colorLight: "#FFFFFF",
        correctLevel: (window as any).QRCode.CorrectLevel.M,
      });
    }
  };

  const handleGenerateClick = () => {
    if (!(window as any).QRCode) {
      toast.error("QR library failed to load. Refresh the page and try again.");
      return;
    }
    const isRefresh = qrGenerated;
    isManualRefreshRef.current = true;
    const newTs = Date.now();
    setQrTimestamp(newTs);
    setSecondsLeft(60);
    setQrGenerated(true);
    try {
      localStorage.setItem(`itemQrGenerated:${item.id}`, "true");
    } catch (_) { }

    setTimeout(() => {
      generateQrCodeMarkup(newTs);
    }, 50);

    if (isRefresh) {
      toast.success("QR Code refreshed!");
    }
  };

  useEffect(() => {
    setQrGenerated(() => {
      try {
        return localStorage.getItem(`itemQrGenerated:${item.id}`) === "true";
      } catch {
        return false;
      }
    });
    setQrTimestamp(Date.now());
    setSecondsLeft(60);
  }, [item.id]);

  useEffect(() => {
    if (qrGenerated) {
      const timer = setTimeout(() => {
        generateQrCodeMarkup();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [qrGenerated, item.id, qrTimestamp]);

  // Auto-refresh timer countdown (1 minute = 60s)
  useEffect(() => {
    if (!qrGenerated) return;

    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          return 60;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [qrGenerated, item.id]);

  // Trigger actual QR re-render when secondsLeft resets to 60 (auto-refresh)
  const prevSecondsRef = React.useRef(secondsLeft);
  useEffect(() => {
    if (isManualRefreshRef.current) {
      isManualRefreshRef.current = false;
      prevSecondsRef.current = secondsLeft;
      return;
    }
    if (prevSecondsRef.current !== 60 && secondsLeft === 60 && qrGenerated) {
      const newTs = Date.now();
      setQrTimestamp(newTs);
      setTimeout(() => generateQrCodeMarkup(newTs), 50);
      toast("QR Code automatically refreshed.");
    }
    prevSecondsRef.current = secondsLeft;
  }, [secondsLeft, qrGenerated]);

  const formatCountdown = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  const handlePrintQr = () => {
    if (!qrCodeRef.current) return;
    const img = qrCodeRef.current.querySelector("img");
    const canvas = qrCodeRef.current.querySelector("canvas");
    let dataUrl = "";
    if (img && img.src) {
      dataUrl = img.src;
    } else if (canvas) {
      dataUrl = canvas.toDataURL("image/png");
    }
    if (!dataUrl) {
      toast.error("Generate the QR code before printing.");
      return;
    }
    const printWindow = window.open("", "_blank", "width=480,height=600");
    if (!printWindow) return;
    const label = String(item.itemName || item.itemTitle || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
    printWindow.document.write(`
      <html>
        <head><title>Print QR Code</title></head>
        <body style="display:flex; align-items:center; justify-content:center; height:100vh; margin:0;">
          <div style="text-align:center;">
            <img src="${dataUrl}" style="width:240px;height:240px;" />
            <div style="margin-top:12px; font-family:Arial, sans-serif; font-size:12px; color:#111827;">
              ${label}
            </div>
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
    printWindow.close();
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const uploadTargetId =
      variant === "inventory-v2" &&
      formData.inventory_category === RAW_MATERIAL_CATEGORY &&
      isInventoryV2RawMaterialGroupParent(item) &&
      gradeMediaParentId
        ? gradeMediaParentId
        : item.id;
    if (!uploadTargetId) {
      toast.error("Save the item before uploading an image");
      return;
    }
    setUploadingImage(true);
    try {
      const uploadData = buildItemAttachmentUploadFormData(file, uploadTargetId);
      const res = await api.post("/api/uploads", uploadData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const fullPath = normalizeUploadResponsePath(res.data);
      if (!fullPath) {
        toast.error("Upload succeeded but no file path was returned");
        return;
      }
      setItemImage(fullPath);
      if (Array.isArray(res.data?.attachments)) {
        setFiles(buildDocumentFiles(res.data.attachments, fullPath));
      } else {
        setFiles((prev) => mergeItemImageIntoDocumentFiles(prev, fullPath, file.name));
      }
      setHasChanges(false);
      const normCover = normalizeUploadPath(fullPath) || fullPath;
      if (
        variant === "inventory-v2" &&
        isInventoryV2RawMaterialGroupParent(item) &&
        gradeParentIds.length > 0
      ) {
        try {
          await Promise.all(
            gradeParentIds.map((pid) => itemService.update(pid, { itemImage: normCover }))
          );
        } catch {
          toast.error("Image uploaded but grade cover could not be synced to all forms.");
        }
      }
      onItemUpdated?.();
      toast.success("Image uploaded");
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        "Failed to upload file";
      toast.error(msg);
    } finally {
      setUploadingImage(false);
      e.target.value = "";
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setHasChanges(true);
  };

  const handleCancel = () => {
    const group = resolvePresetOrOther(item.inventory_group, CONSUMABLES_HARDWARE_GROUPS);
    const subtype = resolvePresetOrOther(item.tooling_subtype, TOOLING_SUBTYPES);
    setFormData({
      itemName: item.itemName || "",
      itemTitle: item.itemTitle || "",
      itemSubtitle: item.itemSubtitle || "",
      location: item.location || "",
      revision: item.revision || "",
      description: internalNotesForForm(item),
      item_type: item.item_type || "Buy Only",
      inventory_category: item.inventory_category || "",
      material_form: item.material_form || "",
      material_grade: item.material_grade || "",
      outer_diameter: item.outer_diameter != null ? String(item.outer_diameter) : "",
      inner_diameter: item.inner_diameter != null ? String(item.inner_diameter) : "",
      stock_length: item.stock_length != null ? String(item.stock_length) : "",
      section_profile: item.section_profile != null ? String(item.section_profile) : "",
      inventory_group: group.select,
      tool_id: item.tool_id || "",
      tooling_subtype: subtype.select,
      tooling_diameter: item.tooling_diameter != null ? String(item.tooling_diameter) : "",
      tooling_length: item.tooling_length != null ? String(item.tooling_length) : "",
      tooling_radius: item.tooling_radius != null ? String(item.tooling_radius) : "",
      tooling_regrindable: item.tooling_regrindable ? "true" : "false",
      consumables_reorderable: item.consumables_reorderable ? "true" : "false",
      tags: item.tags ? item.tags.join(", ") : "",
      material: item.material || "",
      grade: item.grade || "",
      shape: item.shape || "",
      thickness: item.thickness || "",
      height: item.height || "",
      length: item.length || "",
      width: item.width || "",
      unit_of_measure: item.unit_of_measure || "",
      minStockOnHand: item.minStockOnHand?.toString() || item.minimum_stock_level?.toString() || "",
      ageYears: defaultAgeYearsFromItem(item.createdAt, ageInDays),
    });
    setInventoryGroupOther(group.other);
    setToolingSubtypeOther(subtype.other);
    setFiles(buildDocumentFiles(item.attachments, item.itemImage));
    setItemImage(item.itemImage || null);
    setHasChanges(false);
  };

  const isBuyType = ITEM_TYPES_BUY.includes(formData.item_type as (typeof ITEM_TYPES_BUY)[number]);
  const isAssemblies = formData.inventory_category === ASSEMBLIES_COMPONENT_CATEGORY;
  /** Categorized inventory stays buy-type; only Assemblies is dual-listed as an item. */
  const isInventoryCategorized = Boolean(formData.inventory_category);
  const itemTypeOptions = isInventoryCategorized ? [...ITEM_TYPES_INVENTORY] : [...ITEM_TYPES_ALL];
  const isConsumables = formData.inventory_category === CONSUMABLES_HARDWARE_CATEGORY;
  const isTooling = formData.inventory_category === TOOLING_CATEGORY;
  const isRawMaterial = formData.inventory_category === RAW_MATERIAL_CATEGORY;

  const handleSave = async () => {
    if (!item.id) return;
    if (
      isInventoryCategorized &&
      !isAssemblies &&
      (formData.item_type === "Make Sell" || formData.item_type === "Make Only")
    ) {
      toast.error(
        "Only Assemblies Component can appear as an item. Other inventory cannot use Make Sell / Make Only"
      );
      return;
    }
    if (isConsumables && !formData.inventory_group) {
      toast.error("Group is required for Consumables & Hardware");
      return;
    }
    if (isConsumables && formData.inventory_group === "Other" && !inventoryGroupOther.trim()) {
      toast.error("Please enter a custom group when Other is selected");
      return;
    }
    if (isConsumables && (!formData.minStockOnHand.trim() || Number(formData.minStockOnHand) <= 0)) {
      toast.error("Minimum stock level is required for Consumables & Hardware");
      return;
    }
    if (isTooling && !formData.tool_id.trim()) {
      toast.error("Tool ID is required for Tooling");
      return;
    }
    if (isTooling && !formData.tooling_subtype.trim()) {
      toast.error("Sub-type is required for Tooling");
      return;
    }
    if (isTooling && formData.tooling_subtype === "Other" && !toolingSubtypeOther.trim()) {
      toast.error("Please enter a custom sub-type when Other is selected");
      return;
    }
    if (isTooling && formData.tooling_regrindable !== "true" && formData.tooling_regrindable !== "false") {
      toast.error("Regrindable Yes/No is required for Tooling");
      return;
    }
    if (isRawMaterial && !gradeHubTitle && !formData.material_form) {
      toast.error("Material Form is required for Raw Material");
      return;
    }
    if (
      isConsumables &&
      formData.consumables_reorderable !== "true" &&
      formData.consumables_reorderable !== "false"
    ) {
      toast.error("Reorder Yes/No is required for Consumables & Hardware");
      return;
    }
    setIsSaving(true);
    try {
      const fd = new FormData();
      const persistedForm =
        variant === "inventory-v2" && isRawMaterial
          ? { ...formData, itemName: formData.material_grade.trim() || formData.itemName }
          : formData;
      Object.entries(persistedForm).forEach(([key, val]) => {
        if (key === "tags") {
          // Tags are legacy-only; any inventory category clears them on save.
          if (formData.inventory_category) {
            fd.append("tags", JSON.stringify([]));
          } else {
            const tagsArray = (val as string).split(",").map((t: string) => t.trim()).filter(Boolean);
            fd.append("tags", JSON.stringify(tagsArray));
          }
        } else if (key === "item_type") {
          fd.append(
            "item_type",
            formData.inventory_category === ASSEMBLIES_COMPONENT_CATEGORY
              ? "Buy Sell"
              : String(val || "")
          );
        } else if (key === "inventory_group") {
          if (!isConsumables) {
            fd.append("inventory_group", "");
          } else {
            const groupValue =
              val === "Other" ? inventoryGroupOther.trim() : String(val || "");
            fd.append("inventory_group", groupValue);
          }
        } else if (key === "tooling_subtype") {
          if (!isTooling) {
            fd.append("tooling_subtype", "");
          } else {
            const subtypeValue =
              val === "Other" ? toolingSubtypeOther.trim() : String(val || "");
            fd.append("tooling_subtype", subtypeValue);
          }
        } else if (key === "material_form") {
          fd.append("material_form", isRawMaterial ? String(val || "") : "");
        } else if (key === "material_grade") {
          const hasGrade =
            isRawMaterial &&
            (formData.material_form === "Round Bar" ||
              formData.material_form === "Hollow Bar" ||
              formData.material_form === "Hex" ||
              formData.material_form === "Sheet" ||
              formData.material_form === "Sheet / Plate" ||
              formData.material_form === "Block" ||
              formData.material_form === "Billet / Block / Flat");
          fd.append(key, hasGrade ? String(val || "") : "");
        } else if (key === "outer_diameter") {
          const isBar =
            isRawMaterial &&
            (formData.material_form === "Round Bar" || formData.material_form === "Hollow Bar");
          fd.append(key, isBar ? String(val || "") : "");
        } else if (key === "stock_length") {
          const hasStockLength =
            isRawMaterial &&
            (formData.material_form === "Round Bar" ||
              formData.material_form === "Hollow Bar" ||
              formData.material_form === "Hex");
          fd.append(key, hasStockLength ? String(val || "") : "");
        } else if (key === "section_profile") {
          fd.append(
            key,
            isRawMaterial && formData.material_form === "Hex" ? String(val || "") : ""
          );
        } else if (key === "inner_diameter") {
          fd.append(
            key,
            isRawMaterial && formData.material_form === "Hollow Bar" ? String(val || "") : ""
          );
        } else if (key === "thickness") {
          const isSheet =
            isRawMaterial &&
            (formData.material_form === "Sheet" || formData.material_form === "Sheet / Plate");
          fd.append(key, isSheet ? String(val || "") : "");
        } else if (key === "width" || key === "length") {
          const hasDim =
            isRawMaterial &&
            (formData.material_form === "Sheet" ||
              formData.material_form === "Sheet / Plate" ||
              formData.material_form === "Block" ||
              formData.material_form === "Billet / Block / Flat");
          fd.append(key, hasDim ? String(val || "") : "");
        } else if (key === "height") {
          const isBlock =
            isRawMaterial &&
            (formData.material_form === "Block" ||
              formData.material_form === "Billet / Block / Flat");
          fd.append(key, isBlock ? String(val || "") : "");
        } else {
          fd.append(key, val as string);
        }
      });
      // Normalize and dedupe attachment paths before saving
      const normalizedAttachments = files
        .map((f) => {
          const p = f.path || "";
          if (p.startsWith("http") || p.startsWith("/")) return p;
          return `/${p}`;
        })
        .filter(Boolean);
      let unique = Array.from(new Set(normalizedAttachments));
      const coverImage = normalizeUploadPath(itemImage);
      if (coverImage && !unique.some((p) => normalizeUploadPath(p) === coverImage)) {
        unique = [...unique, coverImage];
      }
      fd.append("attachments", JSON.stringify(unique));
      fd.append("itemImage", coverImage || "");

      const saveTargetId =
        showGradeMaterialHub && gradeMediaParentId ? gradeMediaParentId : item.id;
      await itemService.update(saveTargetId, fd);
      if (showGradeMaterialHub && gradeParentIds.length > 0) {
        const norm = coverImage || "";
        await Promise.all(
          gradeParentIds
            .filter((pid) => pid !== saveTargetId)
            .map((pid) => itemService.update(pid, { itemImage: norm }))
        );
      }
      if (variant === "inventory-v2") {
        const groupParentId = item.parentItemId ?? item.parent_item_id;
        const isGroupParent = Boolean(item.isGroup ?? item.is_group);
        const notes = formData.description || "";
        if (groupParentId && !isGroupParent) {
          await itemService.update(groupParentId, { description: notes });
        } else if (isGroupParent) {
          try {
            const ctx = await inventoryV2GroupService.getGroupContext(item.id);
            await Promise.all(
              (ctx.sizes || []).map((s) => itemService.update(s.id, { description: notes }))
            );
          } catch {
            /* sizes optional */
          }
        }
      }
      toast.success("Item updated successfully");
      setHasChanges(false);
      onItemUpdated?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update item");
    } finally {
      setIsSaving(false);
    }
  };

  const inputClass = "w-full border border-gray-200 rounded-full px-4 py-2.5 text-sm text-gray-900 focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none transition-colors";
  const selectClass = "w-full border border-gray-200 rounded-full px-4 py-2.5 text-sm text-gray-900 focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none transition-colors appearance-none bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20width%3D%2220%22%20height%3D%2220%22%20viewBox%3D%220%200%2020%2020%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cpath%20d%3D%22M5%207.5L10%2012.5L15%207.5%22%20stroke%3D%22%236B7280%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E')] bg-[length:20px_20px] bg-[right_12px_center] bg-no-repeat";
  const textareaClass = "w-full border border-gray-200 rounded-2xl px-4 py-3 text-sm text-gray-900 focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] outline-none transition-colors resize-none";
  const labelClass = "block text-[13px] font-bold text-gray-900 mb-1.5";

  const handleInventoryCategoryChange = (value: string) => {
    setFormData((prev) => {
      const wasMake = prev.item_type === "Make Sell" || prev.item_type === "Make Only";
      let nextType = prev.item_type;
      if (value === ASSEMBLIES_COMPONENT_CATEGORY) {
        nextType = "Buy Sell";
      } else if (value && wasMake) {
        nextType = "Buy Only";
      }
      return {
        ...prev,
        inventory_category: value,
        item_type: nextType,
        tags: value ? "" : prev.tags,
        inventory_group: value === CONSUMABLES_HARDWARE_CATEGORY ? prev.inventory_group : "",
        tooling_subtype: value === TOOLING_CATEGORY ? prev.tooling_subtype : "",
        material_form: value === RAW_MATERIAL_CATEGORY ? prev.material_form : "",
        material_grade: value === RAW_MATERIAL_CATEGORY ? prev.material_grade : "",
        outer_diameter: value === RAW_MATERIAL_CATEGORY ? prev.outer_diameter : "",
        stock_length: value === RAW_MATERIAL_CATEGORY ? prev.stock_length : "",
      };
    });
    if (value !== CONSUMABLES_HARDWARE_CATEGORY) setInventoryGroupOther("");
    if (value !== TOOLING_CATEGORY) setToolingSubtypeOther("");
    setHasChanges(true);
  };

  const handleItemTypeSelect = (nextType: string) => {
    if (isInventoryCategorized && (nextType === "Make Sell" || nextType === "Make Only")) {
      toast.error(
        "Only Assemblies Component can appear as an item. Other inventory stays Buy*"
      );
      return;
    }
    setFormData((prev) => ({ ...prev, item_type: nextType }));
    setHasChanges(true);
  };

  const isV2GroupParent =
    variant === "inventory-v2" && Boolean(item.isGroup ?? item.is_group);
  const v2GroupParentItemId = item.parentItemId ?? item.parent_item_id;
  const isV2GroupSizeChild =
    variant === "inventory-v2" && Boolean(v2GroupParentItemId) && !isV2GroupParent;
  const showGradeMaterialHub =
    variant === "inventory-v2" && isRawMaterial && isInventoryV2RawMaterialGroupParent(item);
  const gradeHubTitle = showGradeMaterialHub
    ? String(formData.material_grade || item.material_grade || item.itemName || "").trim()
    : "";
  const v2SharedMediaItemId =
    showGradeMaterialHub && gradeMediaParentId ? gradeMediaParentId : item.id;

  useEffect(() => {
    if (!showGradeMaterialHub || !gradeHubTitle) {
      setGradeMediaParentId(null);
      setGradeParentIds([]);
      return;
    }
    let cancelled = false;
    inventoryV2GroupService
      .listRawMaterialParentsByGrade(gradeHubTitle)
      .then(async (parents) => {
        if (cancelled || !parents.length) return;
        const ids = parents.map((p) => p.parentId);
        setGradeParentIds(ids);
        const anchorId = gradeMediaAnchorParentId(ids);
        if (anchorId) setGradeMediaParentId(anchorId);

        const cover = pickGradeCoverImage(
          parents.map((p) => ({ parentId: p.parentId, itemImage: p.itemImage }))
        );
        if (cover) setItemImage(cover);

        const mediaAnchor = anchorId ?? parents[0]?.parentId;
        if (!mediaAnchor) return;
        const mediaItem = await itemService.getById(mediaAnchor).catch(() => null);
        if (cancelled || !mediaItem) return;
        setFiles(catalogItemMediaFiles(mediaItem));
        if (!cover && mediaItem.itemImage) setItemImage(mediaItem.itemImage);
      })
      .catch(() => {
        if (!cancelled) {
          setGradeMediaParentId(null);
          setGradeParentIds([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [showGradeMaterialHub, gradeHubTitle, item.id]);

  useEffect(() => {
    setActiveSizesParentId(item.id);
    setActiveMaterialForm(String(item.material_form || formData.material_form || ""));
  }, [item.id]);

  useEffect(() => {
    if (!showGradeMaterialHub || !gradeHubTitle) return;
    const formParam = searchParams.get("form")?.trim();
    if (!formParam) return;
    let cancelled = false;
    inventoryV2GroupService
      .listRawMaterialParentsByGrade(gradeHubTitle)
      .then((parents) => {
        if (cancelled) return;
        const row = parents.find((p) => String(p.material_form || "").trim() === formParam);
        if (row) {
          setActiveSizesParentId(row.parentId);
          setActiveMaterialForm(formParam);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [showGradeMaterialHub, gradeHubTitle, item.id]);

  useEffect(() => {
    if (!isV2GroupSizeChild || !v2GroupParentItemId) return;
    let cancelled = false;
    itemService
      .getById(v2GroupParentItemId)
      .then((parent) => {
        if (cancelled) return;
        setFiles(
          variant === "inventory-v2"
            ? toQuotationFiles(parent.attachments)
            : catalogItemMediaFiles(parent)
        );
        setItemImage(parent.itemImage || null);
        const parentNotes = String(parent.description ?? "").trim();
        const itemNotes = String(item.description ?? "").trim();
        setFormData((prev) => ({
          ...prev,
          revision: prev.revision?.trim() ? prev.revision : parent.revision || "",
          description: parentNotes || itemNotes || prev.description || "",
        }));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isV2GroupSizeChild, v2GroupParentItemId, item.id]);

  if (variant === "items-v2") {
    return (
      <div className="flex flex-col gap-6" onWheelCapture={preventWheelOnNumberInput}>
        <ItemsCatalogDetailsSummarySection
          item={item}
          formData={{
            itemName: formData.itemName,
            itemTitle: formData.itemTitle,
            itemSubtitle: formData.itemSubtitle,
            location: formData.location,
            description: formData.description,
            item_type: formData.item_type,
            tags: formData.tags,
            minStockOnHand: formData.minStockOnHand,
            unit_of_measure: formData.unit_of_measure,
          }}
          files={files}
          itemImage={itemImage}
          uploadingImage={uploadingImage}
          isSaving={isSaving}
          hasChanges={hasChanges}
          qrGenerated={qrGenerated}
          secondsLeft={secondsLeft}
          qrCodeRef={qrCodeRef}
          formatCountdown={formatCountdown}
          itemTypeOptions={itemTypeOptions}
          onGenerateQr={handleGenerateClick}
          onPrintQr={handlePrintQr}
          onSave={handleSave}
          onCancel={handleCancel}
          onChange={handleChange}
          onItemTypeChange={handleItemTypeSelect}
          onImageUpload={handleImageUpload}
          onRemoveImage={() => {
            setItemImage(null);
            setHasChanges(true);
          }}
        />
        <InventoryV2DetailsDocumentsSection
          layout="viewer"
          itemId={item.id}
          files={files}
          itemImage={normalizeUploadPath(itemImage) || itemImage}
          showCoverBadge={true}
          showSetAsCoverButton={true}
          onFilesChange={(next) => {
            setFiles(next);
            setHasChanges(true);
          }}
          onSetCoverImage={async (path) => {
            const norm = normalizeUploadPath(path) || path;
            setItemImage(norm);
            setHasChanges(true);
            try {
              await itemService.update(item.id, { itemImage: norm });
              toast.success(`Cover image set to ${norm.split("/").pop()}`);
              onItemUpdated?.();
            } catch {
              toast.success("Cover image selected");
            }
          }}
          onCadUploaded={() => {
            setSearchParams(
              (prev) => {
                const next = new URLSearchParams(prev);
                next.set("tab", "cadmodel");
                return next;
              },
              { replace: true }
            );
          }}
        />
        <ItemsCatalogDetailsLinkedCustomersSection itemId={item.id} />
      </div>
    );
  }

  if (variant === "inventory-v2") {
    return (
      <div className="flex flex-col gap-6" onWheelCapture={preventWheelOnNumberInput}>
        <InventoryV2DetailsSummarySection
          item={item}
          formData={formData}
          files={files}
          itemImage={itemImage}
          uploadingImage={uploadingImage}
          isSaving={isSaving}
          hasChanges={hasChanges}
          qrGenerated={qrGenerated}
          secondsLeft={secondsLeft}
          qrCodeRef={qrCodeRef}
          formatCountdown={formatCountdown}
          onGenerateQr={handleGenerateClick}
          onPrintQr={handlePrintQr}
          onSave={handleSave}
          onCancel={handleCancel}
          onChange={handleChange}
          onCategoryChange={handleInventoryCategoryChange}
          onItemTypeChange={handleItemTypeSelect}
          onImageUpload={handleImageUpload}
          onRemoveImage={() => {
            setItemImage(null);
            setHasChanges(true);
          }}
          isInventoryCategorized={isInventoryCategorized}
          isAssemblies={isAssemblies}
          isBuyType={isBuyType}
          isConsumables={isConsumables}
          isTooling={isTooling}
          isRawMaterial={isRawMaterial}
          isV2GroupParent={isV2GroupParent}
          mediaReadOnly={isV2GroupSizeChild}
          consumablesGroupOther={inventoryGroupOther}
          quantityOnHand={Number(item.inventory?.quantityOnHand ?? 0)}
          gradeHubTitle={gradeHubTitle || null}
        />
        {((isRawMaterial && isV2GroupParent) || (isTooling && !isV2GroupSizeChild)) && (
          <InventoryV2DetailsSizesSection
            item={item}
            sizesParentItemId={showGradeMaterialHub ? activeSizesParentId : null}
            onSizesChanged={onItemUpdated}
            onGroupDeleted={onV2GroupDeleted}
            gradeMaterialForm={
              showGradeMaterialHub && gradeHubTitle
                ? {
                    materialGrade: gradeHubTitle,
                    activeParentId: activeSizesParentId,
                    activeMaterialForm,
                    onSelectParent: (parentId, form) => {
                      if (parentId === activeSizesParentId) return;
                      setActiveSizesParentId(parentId);
                      setActiveMaterialForm(form);
                      setSearchParams(
                        (prev) => {
                          const next = new URLSearchParams(prev);
                          next.set("form", form);
                          if (gradeHubTitle) next.set("grade", gradeHubTitle);
                          return next;
                        },
                        { replace: true }
                      );
                    },
                    onAddMaterialForm: (form) => {
                      const q = new URLSearchParams({
                        create: "1",
                        materialGrade: gradeHubTitle,
                        materialForm: form,
                      });
                      navigate(`/inventory-v2?${q.toString()}`);
                    },
                  }
                : null
            }
          />
        )}
        <InventoryV2DetailsDocumentsSection
          itemId={v2SharedMediaItemId}
          files={files}
          readOnly={isV2GroupSizeChild}
          showCoverBadge={false}
          showSetAsCoverButton={false}
          onFilesChange={async (next) => {
            const prevPaths = new Set(files.map((f) => normalizeUploadPath(f.path) || f.path));
            setFiles(next);
            setHasChanges(true);
            const newPaths = next
              .map((f) => normalizeUploadPath(f.path) || f.path)
              .filter((p) => p && !prevPaths.has(p));
            if (newPaths.length) {
              try {
                const updated = await itemService.appendAttachments(v2SharedMediaItemId, newPaths);
                if (Array.isArray(updated) && updated.length) {
                  setFiles(buildDocumentFiles(updated, null));
                }
                onItemUpdated?.();
              } catch {
                toast.error("Uploaded file could not be saved to the item. Use Save changes to retry.");
              }
            }
          }}
          onCadUploaded={() => {
            setSearchParams(
              (prev) => {
                const next = new URLSearchParams(prev);
                next.set("tab", "cadmodel");
                return next;
              },
              { replace: true }
            );
          }}
        />
        <InventoryV2DetailsLinkedVendorsSection item={item} isGroupParent={isV2GroupParent} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Summary Card */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between bg-white">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center text-[#A00000]">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[15px] font-bold text-gray-900 leading-tight">Summary</h3>
              <p className="text-[12px] text-gray-500 font-medium mt-0.5">Basic details and information</p>
            </div>
          </div>
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleGenerateClick}
                className="item-qr-btn"
              >
                {qrGenerated ? "Refresh QR Code" : "Generate QR Code"}
              </button>
              {qrGenerated && (
                <button
                  type="button"
                  onClick={handlePrintQr}
                  className="item-qr-btn secondary"
                >
                  Print QR Code
                </button>
              )}
            </div>
            {hasChanges && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={isSaving}
                  className="px-4 py-1.5 text-sm font-semibold text-gray-600 hover:text-gray-900 border border-gray-200 rounded-full"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving}
                  className="px-4 py-1.5 text-sm font-semibold text-white bg-[#A00000] hover:bg-[#8A0000] rounded-full flex items-center gap-2"
                >
                  {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save changes
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="p-6">
          <div className="flex flex-col lg:flex-row gap-8">
            <div className="flex flex-col items-center gap-3 shrink-0">
              <div className="w-48 h-48 rounded-xl border border-gray-200 bg-white flex items-center justify-center overflow-hidden p-2 relative group">
                {(() => {
                  const preview = resolveItemSummaryPreview({
                    itemImage,
                    documentFiles: files,
                    item,
                  });

                  if (!preview) return <Box className="w-12 h-12 text-gray-300" />;
                  if (preview.variant === "image") {
                    return (
                      <AuthenticatedImagePreview
                        url={preview.path}
                        title={formData.itemName || "Item picture"}
                        fit="contain"
                        className="w-full h-full rounded-lg"
                      />
                    );
                  }
                  if (preview.variant === "pdf") {
                    return (
                      <PdfThumbnail
                        url={preview.path}
                        height={180}
                        className="w-full h-full object-contain rounded-lg"
                      />
                    );
                  }
                  return (
                    <AttachmentPreview
                      path={preview.path}
                      name={preview.name}
                      showName={false}
                      showHoverPreview={false}
                      thumbnailClassName="w-full h-full max-h-[180px] rounded-lg"
                    />
                  );
                })()}
              </div>
              <div className="flex items-center gap-2">
                <label className="cursor-pointer px-3 py-1.5 bg-[#A00000] text-white text-xs font-semibold rounded-full hover:bg-[#8A0000] inline-flex items-center gap-1.5">
                  {uploadingImage ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                  {uploadingImage ? "Uploading…" : "Change Image"}
                  <input type="file" className="hidden" onChange={handleImageUpload} disabled={uploadingImage} />
                </label>
                {itemImage && isCatalogPhotoCoverPath(itemImage) && (
                  <button
                    type="button"
                    onClick={() => { setItemImage(null); setHasChanges(true); }}
                    className="px-3 py-1.5 bg-gray-100 text-gray-600 text-xs font-semibold rounded-full hover:bg-gray-200"
                  >
                    Remove
                  </button>
                )}
              </div>

              {qrGenerated && (
                <div className="item-qr-card" id="itemQrCard">
                  <div className="item-qr-code" ref={qrCodeRef}></div>
                  <div className="font-semibold text-[#1F192F] text-sm mb-1 text-center">Item QR Code</div>
                  <div className="text-xs text-gray-500 text-center max-w-[160px]">
                    Scan the QR code to open the details of this item.
                  </div>
                  <div className="mt-2.5 flex items-center justify-center gap-1.5 text-[11px] text-gray-500 bg-gray-50 px-2.5 py-1 rounded-full border border-gray-100">
                    <Clock className="w-3 h-3 text-gray-400 shrink-0" />
                    <span>Auto-refreshes in <strong className="text-gray-700 font-mono">{formatCountdown(secondsLeft)}</strong></span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex-1 flex flex-col gap-6">
              <div>
                <label className={labelClass}>Item Name <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  name="itemName"
                  value={formData.itemName}
                  onChange={handleChange}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Supplementary Information</label>
                <textarea
                  name="itemTitle"
                  value={formData.itemTitle}
                  onChange={handleChange}
                  className={textareaClass}
                  rows={3}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-6 mt-6">
            <div>
              <label className={labelClass}>Item Subtitle</label>
              <input
                type="text"
                name="itemSubtitle"
                value={formData.itemSubtitle}
                onChange={handleChange}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Revision</label>
              <input
                type="text"
                name="revision"
                value={formData.revision}
                onChange={handleChange}
                placeholder="e.g. Rev A"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Location</label>
              <input
                type="text"
                name="location"
                value={formData.location}
                onChange={handleChange}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Item Type</label>
              <select
                name="item_type"
                value={formData.item_type}
                onChange={(e) => {
                  const nextType = e.target.value;
                  // Inventory categories cannot become Make* item types.
                  if (
                    isInventoryCategorized &&
                    (nextType === "Make Sell" || nextType === "Make Only")
                  ) {
                    toast.error(
                      "Only Assemblies Component can appear as an item. Other inventory stays Buy*"
                    );
                    return;
                  }
                  handleChange(e);
                }}
                disabled={isAssemblies}
                className={selectClass}
              >
                {itemTypeOptions.map((type) => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
              {isInventoryCategorized && !isAssemblies && (
                <p className="text-[10px] text-gray-500 mt-0.5">
                  Inventory cannot be converted to Make Sell / Make Only. Only Assemblies Component is dual-listed as an item.
                </p>
              )}
            </div>
            <div className="md:col-span-2">
              <label className={labelClass}>Internal Item Notes</label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleChange}
                rows={3}
                className={textareaClass}
              />
            </div>
            {isBuyType && (
              <div>
                <label className={labelClass}>Category</label>
                <select
                  name="inventory_category"
                  value={formData.inventory_category}
                  onChange={(e) => {
                    const value = e.target.value;
                    setFormData((prev) => {
                      const wasMake =
                        prev.item_type === "Make Sell" || prev.item_type === "Make Only";
                      let nextType = prev.item_type;
                      if (value === ASSEMBLIES_COMPONENT_CATEGORY) {
                        nextType = "Buy Sell";
                      } else if (value && wasMake) {
                        // Non-assemblies inventory cannot be Make* item types.
                        nextType = "Buy Only";
                      }
                      return {
                        ...prev,
                        inventory_category: value,
                        item_type: nextType,
                        // Category replaces legacy tags
                        tags: value ? "" : prev.tags,
                        inventory_group:
                          value === CONSUMABLES_HARDWARE_CATEGORY ? prev.inventory_group : "",
                        tooling_subtype:
                          value === TOOLING_CATEGORY ? prev.tooling_subtype : "",
                        material_form:
                          value === RAW_MATERIAL_CATEGORY ? prev.material_form : "",
                        material_grade:
                          value === RAW_MATERIAL_CATEGORY ? prev.material_grade : "",
                        outer_diameter:
                          value === RAW_MATERIAL_CATEGORY ? prev.outer_diameter : "",
                        stock_length:
                          value === RAW_MATERIAL_CATEGORY ? prev.stock_length : "",
                      };
                    });
                    if (value !== CONSUMABLES_HARDWARE_CATEGORY) setInventoryGroupOther("");
                    if (value !== TOOLING_CATEGORY) setToolingSubtypeOther("");
                    setHasChanges(true);
                  }}
                  className={selectClass}
                >
                  <option value="">Select inventory category</option>
                  {INVENTORY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            )}
            {isBuyType && isConsumables && (
              <>
                <div>
                  <label className={labelClass}>Group *</label>
                  <select
                    name="inventory_group"
                    value={formData.inventory_group}
                    onChange={(e) => {
                      handleChange(e);
                      if (e.target.value !== "Other") setInventoryGroupOther("");
                    }}
                    className={selectClass}
                  >
                    <option value="">Select group</option>
                    {CONSUMABLES_HARDWARE_GROUPS.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
                {formData.inventory_group === "Other" && (
                  <div>
                    <label className={labelClass}>Custom group *</label>
                    <input
                      type="text"
                      value={inventoryGroupOther}
                      onChange={(e) => {
                        setInventoryGroupOther(e.target.value);
                        setHasChanges(true);
                      }}
                      className={inputClass}
                      placeholder="Enter group name"
                    />
                  </div>
                )}
                <div>
                  <label className={labelClass}>Reorder? *</label>
                  <select
                    name="consumables_reorderable"
                    value={formData.consumables_reorderable}
                    onChange={handleChange}
                    className={selectClass}
                  >
                    <option value="false">No</option>
                    <option value="true">Yes</option>
                  </select>
                  <p className="text-[10px] text-gray-500 mt-0.5">
                    Yes = appears in reusable items when completing a Job
                  </p>
                </div>
              </>
            )}
            {isBuyType && isTooling && (
              <>
                <div>
                  <label className={labelClass}>Tool ID *</label>
                  <input
                    type="text"
                    name="tool_id"
                    value={formData.tool_id}
                    onChange={handleChange}
                    className={inputClass}
                    placeholder="Enter tool ID"
                  />
                </div>
                <div>
                  <label className={labelClass}>Sub-type *</label>
                  <select
                    name="tooling_subtype"
                    value={formData.tooling_subtype}
                    onChange={(e) => {
                      handleChange(e);
                      if (e.target.value !== "Other") setToolingSubtypeOther("");
                    }}
                    className={selectClass}
                  >
                    <option value="">Select sub-type</option>
                    {TOOLING_SUBTYPES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                {formData.tooling_subtype === "Other" && (
                  <div>
                    <label className={labelClass}>Custom sub-type *</label>
                    <input
                      type="text"
                      value={toolingSubtypeOther}
                      onChange={(e) => {
                        setToolingSubtypeOther(e.target.value);
                        setHasChanges(true);
                      }}
                      className={inputClass}
                      placeholder="Enter sub-type"
                    />
                  </div>
                )}
                <div>
                  <label className={labelClass}>Diameter (mm)</label>
                  <input
                    type="number"
                    name="tooling_diameter"
                    value={formData.tooling_diameter}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Length (mm)</label>
                  <input
                    type="number"
                    name="tooling_length"
                    value={formData.tooling_length}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Radius</label>
                  <input
                    type="number"
                    name="tooling_radius"
                    value={formData.tooling_radius}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Reusable *</label>
                  <select
                    name="tooling_regrindable"
                    value={formData.tooling_regrindable}
                    onChange={handleChange}
                    className={selectClass}
                  >
                    <option value="false">No</option>
                    <option value="true">Yes</option>
                  </select>
                  <p className="text-[10px] text-gray-500 mt-0.5">
                    Yes = appears when destroying an item / reporting tool breakage during a Job
                  </p>
                </div>
              </>
            )}
            {isBuyType && isRawMaterial && (
              <>
                <div>
                  <label className={labelClass}>Material Form *</label>
                  <select
                    name="material_form"
                    value={formData.material_form}
                    onChange={(e) => {
                      handleChange(e);
                      if (
                        e.target.value !== "Round Bar" &&
                        e.target.value !== "Hollow Bar" &&
                        e.target.value !== "Hex" &&
                        e.target.value !== "Sheet" &&
                        e.target.value !== "Block"
                      ) {
                        setFormData((prev) => ({
                          ...prev,
                          material_grade: "",
                          outer_diameter: "",
                          inner_diameter: "",
                          stock_length: "",
                          section_profile: "",
                          thickness: "",
                          width: "",
                          length: "",
                          height: "",
                        }));
                      }
                    }}
                    className={selectClass}
                  >
                    <option value="">Select material form</option>
                    {RAW_MATERIAL_FORMS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
                {formData.material_form === "Round Bar" ||
                formData.material_form === "Hollow Bar" ||
                formData.material_form === "Hex" ||
                formData.material_form === "Sheet" ||
                formData.material_form === "Block" ? (
                  <div>
                    <label className={labelClass}>Material Grade</label>
                    <input
                      type="text"
                      name="material_grade"
                      value={formData.material_grade}
                      onChange={handleChange}
                      placeholder="e.g 316L, EN8, 6082-T6"
                      className={inputClass}
                    />
                  </div>
                ) : (
                  <div />
                )}
                {formData.material_form === "Round Bar" && (
                  <>
                    <div>
                      <label className={labelClass}>Outer Diameter</label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          name="outer_diameter"
                          value={formData.outer_diameter}
                          onChange={handleChange}
                          placeholder="0"
                          className={`${inputClass} pr-10`}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                    <div>
                      <label className={labelClass}>Stock Length</label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          name="stock_length"
                          value={formData.stock_length}
                          onChange={handleChange}
                          placeholder="0"
                          className={`${inputClass} pr-10`}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                  </>
                )}
                {formData.material_form === "Hollow Bar" && (
                  <>
                    <div>
                      <label className={labelClass}>Outer Diameter</label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          name="outer_diameter"
                          value={formData.outer_diameter}
                          onChange={handleChange}
                          placeholder="0"
                          className={`${inputClass} pr-10`}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                    <div>
                      <label className={labelClass}>Inner Diameter</label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          name="inner_diameter"
                          value={formData.inner_diameter}
                          onChange={handleChange}
                          placeholder="0"
                          className={`${inputClass} pr-10`}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                    <div>
                      <label className={labelClass}>Stock Length</label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          name="stock_length"
                          value={formData.stock_length}
                          onChange={handleChange}
                          placeholder="0"
                          className={`${inputClass} pr-10`}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                  </>
                )}
                {formData.material_form === "Hex" && (
                  <>
                    <div>
                      <label className={labelClass}>Section Profile</label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          name="section_profile"
                          value={formData.section_profile}
                          onChange={handleChange}
                          placeholder="Across flats (e.g. 19)"
                          className={`${inputClass} pr-10`}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                    <div>
                      <label className={labelClass}>Stock Length</label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          name="stock_length"
                          value={formData.stock_length}
                          onChange={handleChange}
                          placeholder="0"
                          className={`${inputClass} pr-10`}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                  </>
                )}
                {formData.material_form === "Sheet" && (
                  <>
                    <div>
                      <label className={labelClass}>Thickness</label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          name="thickness"
                          value={formData.thickness}
                          onChange={handleChange}
                          placeholder="0"
                          className={`${inputClass} pr-10`}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                    <div>
                      <label className={labelClass}>Width</label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          name="width"
                          value={formData.width}
                          onChange={handleChange}
                          placeholder="0"
                          className={`${inputClass} pr-10`}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                    <div>
                      <label className={labelClass}>Length</label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          name="length"
                          value={formData.length}
                          onChange={handleChange}
                          placeholder="0"
                          className={`${inputClass} pr-10`}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                  </>
                )}
                {formData.material_form === "Block" && (
                  <>
                    <div>
                      <label className={labelClass}>Length</label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          name="length"
                          value={formData.length}
                          onChange={handleChange}
                          placeholder="0"
                          className={`${inputClass} pr-10`}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                    <div>
                      <label className={labelClass}>Height</label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          name="height"
                          value={formData.height}
                          onChange={handleChange}
                          placeholder="0"
                          className={`${inputClass} pr-10`}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                    <div>
                      <label className={labelClass}>Width</label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          name="width"
                          value={formData.width}
                          onChange={handleChange}
                          placeholder="0"
                          className={`${inputClass} pr-10`}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                    <div />
                  </>
                )}
              </>
            )}
            {!formData.inventory_category && (
              <div>
                <label className={labelClass}>Tag</label>
                <select
                  name="tags"
                  value={formData.tags}
                  onChange={handleChange}
                  className={selectClass}
                >
                  <option value="">Select tag</option>
                  {["Material", "Tools", "Other"].map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <p className="text-[10px] text-gray-500 mt-0.5">
                  Legacy only. Selecting a Category removes tags.
                </p>
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* Properties Card */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-6 py-5 border-b border-gray-100 bg-white">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center text-[#A00000]">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[15px] font-bold text-gray-900 leading-tight">Properties</h3>
              <p className="text-[12px] text-gray-500 font-medium mt-0.5">Basic details and information</p>
            </div>
          </div>
        </div>
        <div className="p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4">
          <div>
            <label className={labelClass}>Material</label>
            <input
              type="text"
              name="material"
              value={formData.material}
              onChange={handleChange}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Grade</label>
            <input
              type="text"
              name="grade"
              value={formData.grade}
              onChange={handleChange}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Shape</label>
            <input
              type="text"
              name="shape"
              value={formData.shape}
              onChange={handleChange}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Thickness</label>
            <input
              type="text"
              name="thickness"
              value={formData.thickness}
              onChange={handleChange}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Height</label>
            <input
              type="text"
              name="height"
              value={formData.height}
              onChange={handleChange}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Length</label>
            <input
              type="text"
              name="length"
              value={formData.length}
              onChange={handleChange}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Width</label>
            <input
              type="text"
              name="width"
              value={formData.width}
              onChange={handleChange}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Min Stock on Hand</label>
            <input
              type="number"
              name="minStockOnHand"
              value={formData.minStockOnHand}
              onChange={handleChange}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>UoM</label>
            <select
              name="unit_of_measure"
              value={formData.unit_of_measure}
              onChange={handleChange}
              className={selectClass}
            >
              <option value="">Select UoM</option>
              {["Pieces", "Kg", "Meter", "Liter", "Foot", "Each"].map((unit) => (
                <option key={unit} value={unit}>{unit}</option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {/* Documents & Files */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 bg-white">
          <h3 className="text-lg font-semibold text-[#1F192F]">Documents & Files</h3>
        </div>
        <div className="p-0">
          <QuotationDocuments
            files={files}
            itemId={item.id}
            entityType="item"
            previewOnHover
            currentCoverImage={normalizeUploadPath(itemImage) || undefined}
            onSetCoverImage={async (path) => {
              const norm = normalizeUploadPath(path) || path;
              setItemImage(norm);
              setHasChanges(true);
              try {
                await itemService.update(item.id, { itemImage: norm });
                toast.success(`Cover image set to ${norm.split("/").pop()}`);
                onItemUpdated?.();
              } catch {
                toast.success("Cover image selected");
              }
            }}
            onChange={(next) => {
              setFiles(next);
              setHasChanges(true);
            }}
            onCadUploaded={() => {
              setSearchParams(
                (prev) => {
                  const next = new URLSearchParams(prev);
                  next.set("tab", "cadmodel");
                  return next;
                },
                { replace: true }
              );
            }}
          />
        </div>
      </Card>

      <ItemLinkedCustomersDirectory itemId={item.id} />
    </div>
  );
};
