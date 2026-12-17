import React, { useEffect, useRef, useState } from "react";
import { File, Image as ImageIcon, UploadCloud, X, Trash2, Star } from "lucide-react";
import toast from "react-hot-toast";
import { api } from "../../lib/api";
import { isPdfPathNormalized } from "../../lib/itemDetailUtils";
import { PdfThumbnail } from "../shared/PdfThumbnail";
import { itemService } from "../../api/itemService";
import {
  ASSEMBLIES_COMPONENT_CATEGORY,
  CONSUMABLES_HARDWARE_CATEGORY,
  CONSUMABLES_HARDWARE_GROUPS,
  CONSUMABLES_HARDWARE_UOMS,
  DEFAULT_INVENTORY_UOMS,
  INVENTORY_CATEGORIES,
  ITEM_TYPES_BUY,
  ITEM_TYPES_FINISHED,
  ITEM_TYPES_INVENTORY,
  RAW_MATERIAL_CATEGORY,
  RAW_MATERIAL_FORMS,
  TOOLING_CATEGORY,
  TOOLING_SUBTYPES,
} from "../../types/item.types";
import type { Vendor } from "../../types/vendor.types";
import { showSuccessToast } from "../ui/CustomToast";
import { documentAlreadyAttached } from "../../lib/lineDocuments";
import { dropDuplicateFiles } from "../../lib/attachmentGuard";

const STATUSES = ["Active", "Draft", "Archived"];

interface Props {
  open: boolean;
  mode: "items" | "inventory";
  onClose: () => void;
  onCreated: (result?: any) => void;
  initialValues?: {
    itemName?: string;
    itemSubtitle?: string;
    description?: string;
    perUnitPrice?: number | string;
    vendorName?: string;
    vendorId?: number;
    itemImage?: string | null;
    attachments?: string[];
  };
}

export const CreateItemModal: React.FC<Props> = ({ open, mode, onClose, onCreated, initialValues }) => {
  const inventoryMode = mode === "inventory";
  const typeOptions = inventoryMode ? [...ITEM_TYPES_INVENTORY] : [...ITEM_TYPES_FINISHED];

  const [saving, setSaving] = useState(false);
  const [nameAlreadyExists, setNameAlreadyExists] = useState(false);
  const [itemName, setItemName] = useState("");
  const [itemSubtitle, setItemSubtitle] = useState("");
  const [perUnitPrice, setPerUnitPrice] = useState("");
  const [itemType, setItemType] = useState(inventoryMode ? "Buy Only" : "Make Sell");
  const [revision, setRevision] = useState("");
  const [status, setStatus] = useState("Active");
  const [location, setLocation] = useState("");
  const [inventoryCategory, setInventoryCategory] = useState("");
  const [inventoryGroup, setInventoryGroup] = useState("");
  const [inventoryGroupOther, setInventoryGroupOther] = useState("");
  const [toolId, setToolId] = useState("");
  const [toolingSubtype, setToolingSubtype] = useState("");
  const [toolingSubtypeOther, setToolingSubtypeOther] = useState("");
  const [toolingDiameter, setToolingDiameter] = useState("");
  const [toolingLength, setToolingLength] = useState("");
  const [toolingRadius, setToolingRadius] = useState("");
  const [toolingRegrindable, setToolingRegrindable] = useState("");
  const [consumablesReorderable, setConsumablesReorderable] = useState("");
  const [materialForm, setMaterialForm] = useState("");
  const [materialGrade, setMaterialGrade] = useState("");
  const [outerDiameter, setOuterDiameter] = useState("");
  const [innerDiameter, setInnerDiameter] = useState("");
  const [stockLength, setStockLength] = useState("");
  const [thickness, setThickness] = useState("");
  const [width, setWidth] = useState("");
  const [length, setLength] = useState("");
  const [height, setHeight] = useState("");
  const [sectionProfile, setSectionProfile] = useState("");
  const [unitOfMeasure, setUnitOfMeasure] = useState("Pieces");
  const [onHand, setOnHand] = useState("0");
  const [minStock, setMinStock] = useState("0");
  const [leadTime, setLeadTime] = useState("");
  const [description, setDescription] = useState("");
  const [itemImage, setItemImage] = useState<string | null>(null);
  const [vendorName, setVendorName] = useState("");
  const [vendorId, setVendorId] = useState<number | null>(null);
  const [speciality, setSpeciality] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [selectedCoverIndex, setSelectedCoverIndex] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [vendorSuggestions, setVendorSuggestions] = useState<Vendor[]>([]);
  const [showVendors, setShowVendors] = useState(false);
  const vendorWrapRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isBuyType = ITEM_TYPES_BUY.includes(itemType as (typeof ITEM_TYPES_BUY)[number]);
  const isConsumables = inventoryCategory === CONSUMABLES_HARDWARE_CATEGORY;
  const isTooling = inventoryCategory === TOOLING_CATEGORY;
  const isRawMaterial = inventoryCategory === RAW_MATERIAL_CATEGORY;
  const unitOptions = isConsumables ? [...CONSUMABLES_HARDWARE_UOMS] : [...DEFAULT_INVENTORY_UOMS];

  const handleCategoryChange = (value: string) => {
    setInventoryCategory(value);
    if (value === ASSEMBLIES_COMPONENT_CATEGORY) {
      setItemType("Buy Sell");
    }
    if (value === CONSUMABLES_HARDWARE_CATEGORY) {
      setMaterialForm("");
      setMaterialGrade("");
      setOuterDiameter("");
      setInnerDiameter("");
      setStockLength("");
      setSectionProfile("");
      setThickness("");
      setWidth("");
      setLength("");
      setHeight("");
      setUnitOfMeasure((prev) =>
        (CONSUMABLES_HARDWARE_UOMS as readonly string[]).includes(prev) ? prev : "Each"
      );
      setToolId("");
      setToolingSubtype("");
      setToolingDiameter("");
      setToolingLength("");
      setToolingRadius("");
      setToolingRegrindable("");
      setToolingSubtypeOther("");
    } else if (value === TOOLING_CATEGORY) {
      setMaterialForm("");
      setMaterialGrade("");
      setOuterDiameter("");
      setInnerDiameter("");
      setStockLength("");
      setThickness("");
      setWidth("");
      setLength("");
      setHeight("");
      setInventoryGroup("");
      setInventoryGroupOther("");
      setConsumablesReorderable("");
      setUnitOfMeasure((prev) =>
        (DEFAULT_INVENTORY_UOMS as readonly string[]).includes(prev) ? prev : "Pieces"
      );
    } else if (value === RAW_MATERIAL_CATEGORY) {
      setInventoryGroup("");
      setInventoryGroupOther("");
      setConsumablesReorderable("");
      setToolId("");
      setToolingSubtype("");
      setToolingSubtypeOther("");
      setToolingDiameter("");
      setToolingLength("");
      setToolingRadius("");
      setToolingRegrindable("");
    } else {
      setMaterialForm("");
      setMaterialGrade("");
      setOuterDiameter("");
      setInnerDiameter("");
      setStockLength("");
      setThickness("");
      setWidth("");
      setLength("");
      setHeight("");
      setInventoryGroup("");
      setInventoryGroupOther("");
      setConsumablesReorderable("");
      setToolId("");
      setToolingSubtype("");
      setToolingSubtypeOther("");
      setToolingDiameter("");
      setToolingLength("");
      setToolingRadius("");
      setToolingRegrindable("");
      setUnitOfMeasure((prev) =>
        (DEFAULT_INVENTORY_UOMS as readonly string[]).includes(prev) ? prev : "Pieces"
      );
    }
  };

  const isImageFile = (file: File) => {
    return file.type.startsWith("image/") || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(file.name);
  };

  const isPdfFile = (file: File) => {
    return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  };

  const isCoverEligibleFile = (file: File) => {
    return isImageFile(file) || isPdfFile(file);
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleFilesAdded = (newFiles: File[]) => {
    if (!newFiles.length) return;
    newFiles = dropDuplicateFiles(newFiles, files);
    const existingForDup = files.map((f) => ({ name: f.name, path: f.name }));
    const accepted: File[] = [];
    let duplicateCount = 0;
    for (const file of newFiles) {
      if (documentAlreadyAttached(existingForDup, file.name)) {
        duplicateCount += 1;
        continue;
      }
      existingForDup.push({ name: file.name, path: file.name });
      accepted.push(file);
    }
    if (duplicateCount > 0) {
      toast.error("The same file already exists.");
    }
    if (!accepted.length) return;
    setFiles((prev) => {
      const combined = [...prev, ...accepted];
      if (!itemImage && selectedCoverIndex === null) {
        const firstImgIdx = combined.findIndex(isImageFile);
        if (firstImgIdx !== -1) {
          setSelectedCoverIndex(firstImgIdx);
        } else {
          const firstPdfIdx = combined.findIndex(isPdfFile);
          if (firstPdfIdx !== -1) {
            setSelectedCoverIndex(firstPdfIdx);
          }
        }
      }
      return combined;
    });
  };

  const handleSetCover = (index: number) => {
    setSelectedCoverIndex(index);
    setItemImage(null);
  };

  const handleRemoveFile = (indexToRemove: number) => {
    setFiles((prev) => {
      const next = prev.filter((_, idx) => idx !== indexToRemove);
      if (selectedCoverIndex === indexToRemove) {
        const nextImgIdx = next.findIndex(isImageFile);
        if (nextImgIdx !== -1) {
          setSelectedCoverIndex(nextImgIdx);
        } else {
          const nextPdfIdx = next.findIndex(isPdfFile);
          setSelectedCoverIndex(nextPdfIdx !== -1 ? nextPdfIdx : null);
        }
      } else if (selectedCoverIndex !== null && selectedCoverIndex > indexToRemove) {
        setSelectedCoverIndex(selectedCoverIndex - 1);
      }
      return next;
    });
  };

  const resetForm = () => {
    setItemName("");
    setItemSubtitle("");
    setPerUnitPrice("");
    setItemType(inventoryMode ? "Buy Only" : "Make Sell");
    setRevision("");
    setStatus("Active");
    setLocation("");
    setInventoryCategory("");
    setInventoryGroup("");
    setInventoryGroupOther("");
    setToolId("");
    setToolingSubtype("");
    setToolingSubtypeOther("");
    setToolingDiameter("");
    setToolingLength("");
    setToolingRadius("");
    setToolingRegrindable("");
    setConsumablesReorderable("");
    setMaterialForm("");
    setUnitOfMeasure("Pieces");
    setOnHand("0");
    setMinStock("0");
    setLeadTime("");
    setDescription("");
    setItemImage(null);
    setSelectedCoverIndex(null);
    setVendorName("");
    setVendorId(null);
    setSpeciality("");
    setFiles([]);
    setVendorSuggestions([]);
    setShowVendors(false);
    setNameAlreadyExists(false);
  };

  useEffect(() => {
    if (!open) return;
    resetForm();
  }, [open, inventoryMode]);

  useEffect(() => {
    if (!open) return;
    const trimmed = itemName.trim();
    if (!trimmed) {
      setNameAlreadyExists(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      itemService
        .checkNameExists(trimmed)
        .then((res) => {
          if (cancelled) return;
          setNameAlreadyExists(Boolean(res.exists && res.item));
        })
        .catch(() => {
          if (!cancelled) setNameAlreadyExists(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, itemName]);

  useEffect(() => {
    if (!open || !initialValues) return;
    setItemName(initialValues.itemName || "");
    setItemSubtitle(initialValues.itemSubtitle || "");
    setDescription(initialValues.description || "");
    setPerUnitPrice(initialValues.perUnitPrice != null ? String(initialValues.perUnitPrice) : "");
    setVendorName(initialValues.vendorName || "");
    if (initialValues.vendorId != null) setVendorId(Number(initialValues.vendorId));
    setItemImage(initialValues.itemImage || null);
  }, [open, initialValues]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (vendorWrapRef.current && !vendorWrapRef.current.contains(e.target as Node)) {
        setShowVendors(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const searchVendors = async (term: string) => {
    if (!term.trim()) {
      setVendorSuggestions([]);
      return;
    }
    try {
      const list = await itemService.searchVendors(term);
      setVendorSuggestions(list);
      setShowVendors(true);
    } catch {
      setVendorSuggestions([]);
    }
  };

  const buildFormData = async () => {
    const fd = new FormData();
    fd.append("itemName", itemName);
    fd.append("itemSubtitle", itemSubtitle);
    fd.append("perUnitPrice", perUnitPrice || "0");
    fd.append(
      "item_type",
      inventoryCategory === ASSEMBLIES_COMPONENT_CATEGORY ? "Buy Sell" : itemType
    );
    if (inventoryMode && inventoryCategory) {
      fd.append("inventory_category", inventoryCategory);
    }
    if (inventoryMode && isConsumables && inventoryGroup) {
      const groupValue =
        inventoryGroup === "Other" ? inventoryGroupOther.trim() : inventoryGroup;
      if (groupValue) fd.append("inventory_group", groupValue);
    }
    if (inventoryMode && isTooling) {
      fd.append("tool_id", toolId);
      const subtypeValue =
        toolingSubtype === "Other" ? toolingSubtypeOther.trim() : toolingSubtype;
      fd.append("tooling_subtype", subtypeValue);
      if (toolingDiameter !== "") fd.append("tooling_diameter", toolingDiameter);
      if (toolingLength !== "") fd.append("tooling_length", toolingLength);
      if (toolingRadius !== "") fd.append("tooling_radius", toolingRadius);
      fd.append("tooling_regrindable", toolingRegrindable === "yes" ? "true" : "false");
    }
    if (inventoryMode && isConsumables) {
      fd.append("consumables_reorderable", consumablesReorderable === "yes" ? "true" : "false");
    }
    if (inventoryMode && isRawMaterial && materialForm) {
      fd.append("material_form", materialForm);
      if (materialForm === "Round Bar" || materialForm === "Hollow Bar") {
        if (materialGrade) fd.append("material_grade", materialGrade);
        if (outerDiameter) fd.append("outer_diameter", outerDiameter);
        if (innerDiameter && materialForm === "Hollow Bar") fd.append("inner_diameter", innerDiameter);
        if (stockLength) fd.append("stock_length", stockLength);
      } else if (materialForm === "Sheet" || materialForm === "Sheet / Plate") {
        if (materialGrade) fd.append("material_grade", materialGrade);
        if (thickness) fd.append("thickness", thickness);
        if (width) fd.append("width", width);
        if (length) fd.append("length", length);
      } else if (materialForm === "Block" || materialForm === "Billet / Block / Flat") {
        if (materialGrade) fd.append("material_grade", materialGrade);
        if (length) fd.append("length", length);
        if (height) fd.append("height", height);
        if (width) fd.append("width", width);
      } else if (materialForm === "Hex" || materialForm === "Hex / Profile Bar" || materialForm === "Hex / Structural Profile") {
        if (materialGrade) fd.append("material_grade", materialGrade);
        if (sectionProfile) fd.append("section_profile", sectionProfile);
        if (stockLength) fd.append("stock_length", stockLength);
      }
    }
    fd.append("revision", revision);
    fd.append("status", status);
    fd.append("location", location);
    fd.append("unit_of_measure", unitOfMeasure);
    fd.append("onHand", onHand || "0");
    fd.append("quantityOnHand", onHand || "0");
    fd.append("minimum_stock_level", minStock || "0");
    if (leadTime) fd.append("lead_time_days", leadTime);
    fd.append("description", description);

    let resolvedImage = itemImage;
    if (!resolvedImage && selectedCoverIndex !== null && files[selectedCoverIndex]) {
      try {
        const uploadData = new FormData();
        uploadData.append("entityType", "item");
        uploadData.append("file", files[selectedCoverIndex]);
        const res = await api.post("/api/uploads", uploadData);
        const uploadedPath = res.data.filePath as string;
        resolvedImage =
          !uploadedPath.startsWith("http") && !uploadedPath.startsWith("/")
            ? `/uploads/${uploadedPath}`
            : uploadedPath;
      } catch (uploadErr) {
        console.warn("Failed to pre-upload cover file:", uploadErr);
      }
    }

    if (resolvedImage) fd.append("itemImage", resolvedImage);
    if (vendorId) fd.append("vendorId", String(vendorId));
    if (vendorName) fd.append("vendorName", vendorName);
    if (speciality) fd.append("speciality", speciality);
    const attachmentPaths = (initialValues?.attachments || []).filter(Boolean);
    if (attachmentPaths.length > 0) fd.append("attachments", JSON.stringify(attachmentPaths));
    files.forEach((f, idx) => {
      if (f.size <= 0) return;
      if (resolvedImage && selectedCoverIndex !== null && idx === selectedCoverIndex) return;
      fd.append("files", f);
    });
    return fd;
  };

  const submitCreate = async () => {
    setSaving(true);
    try {
      const formData = await buildFormData();
      const data = await itemService.create(formData);
      showSuccessToast(inventoryMode ? "Inventory created successfully" : "Item created successfully");
      onCreated(data);
      onClose();
    } catch (err: any) {
      if (err?.response?.status === 409 && err?.response?.data?.isDuplicate) {
        setNameAlreadyExists(true);
        toast.error("Item already exists");
        return;
      }
      toast.error(err?.response?.data?.message || (inventoryMode ? "Failed to create inventory" : "Failed to create item"));
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) {
      toast.error(inventoryMode ? "Inventory name is required" : "Item name is required");
      return;
    }
    if (inventoryMode && !inventoryCategory) {
      toast.error("Category is required for new inventory");
      return;
    }
    if (inventoryMode && isConsumables && !inventoryGroup) {
      toast.error("Group is required for Consumables & Hardware");
      return;
    }
    if (inventoryMode && isConsumables && inventoryGroup === "Other" && !inventoryGroupOther.trim()) {
      toast.error("Please enter a custom group when Other is selected");
      return;
    }
    if (inventoryMode && isConsumables && (!minStock.trim() || Number(minStock) <= 0)) {
      toast.error("Minimum stock level is required for Consumables & Hardware");
      return;
    }
    if (inventoryMode && isTooling && !toolId.trim()) {
      toast.error("Tool ID is required for Tooling");
      return;
    }
    if (inventoryMode && isTooling && !toolingSubtype.trim()) {
      toast.error("Sub-type is required for Tooling");
      return;
    }
    if (inventoryMode && isTooling && toolingSubtype === "Other" && !toolingSubtypeOther.trim()) {
      toast.error("Please enter a custom sub-type when Other is selected");
      return;
    }
    if (inventoryMode && isTooling && toolingRegrindable !== "yes" && toolingRegrindable !== "no") {
      toast.error("Reusable Yes/No is required for Tooling");
      return;
    }
    if (inventoryMode && isConsumables && consumablesReorderable !== "yes" && consumablesReorderable !== "no") {
      toast.error("Reorder Yes/No is required for Consumables & Hardware");
      return;
    }
    if (inventoryMode && isRawMaterial && !materialForm) {
      toast.error("Material Form is required for Raw Material");
      return;
    }
    if (isBuyType && !perUnitPrice.trim()) {
      toast.error(inventoryMode ? "Per unit price is required for inventory" : "Per unit price is required for buy items");
      return;
    }
    if (nameAlreadyExists) {
      toast.error("Item already exists");
      return;
    }
    await submitCreate();
  };

  const selectedCoverFile = selectedCoverIndex !== null ? files[selectedCoverIndex] : null;
  const activeCoverUrl =
    itemImage ||
    (selectedCoverFile
      ? (isCoverEligibleFile(selectedCoverFile) ? URL.createObjectURL(selectedCoverFile) : null)
      : null);
  const activeCoverIsPdf = selectedCoverFile
    ? isPdfFile(selectedCoverFile)
    : Boolean(itemImage && (isPdfPathNormalized(itemImage) || /\.pdf$/i.test(itemImage)));

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6">
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[min(92vh,900px)] flex flex-col animate-in fade-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-item-modal-title"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 shrink-0">
          <div>
            <h2 id="create-item-modal-title" className="text-lg font-bold text-gray-900">
              {inventoryMode ? "Add Inventory" : "Add Item"}
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              {inventoryMode
                ? "Raw materials, tools, consumables & buy stock (Buy Only / Buy Lot Tracked / Buy Sell)"
                : "Manufactured products (Make Sell / Make Only)"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full text-sm font-medium text-gray-600 border border-gray-200 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="create-item-form"
              disabled={saving || nameAlreadyExists}
              className="px-5 py-2 rounded-full text-sm font-semibold text-white bg-[#A00000] hover:bg-[#8A0000] disabled:opacity-50"
            >
              {saving ? "Saving…" : inventoryMode ? "Save Inventory" : "Save Item"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <form id="create-item-form" onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="px-5 py-4 space-y-4 overflow-y-auto flex-1">
            {/* Top Cover Image Indicator */}
            {!inventoryMode && (
              <div className="flex flex-wrap items-center gap-4 p-3 bg-gray-50/70 border border-gray-100 rounded-xl">
                <div className="w-16 h-16 rounded-xl border border-gray-200 bg-white overflow-hidden flex items-center justify-center shrink-0 shadow-sm relative group">
                  {activeCoverUrl ? (
                    activeCoverIsPdf ? (
                      <PdfThumbnail
                        url={activeCoverUrl}
                        width={64}
                        height={64}
                        fit="cover"
                        className="w-full h-full"
                      />
                    ) : (
                      <img src={activeCoverUrl} alt="" className="w-full h-full object-cover" />
                    )
                  ) : (
                    <ImageIcon className="w-6 h-6 text-gray-300" />
                  )}
                  {activeCoverUrl && (
                    <div className="absolute bottom-0 inset-x-0 bg-black/60 text-[9px] text-white font-bold text-center py-0.5">
                      Cover
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-1 min-w-0">
                  <p className="text-xs font-bold text-gray-800">
                    {activeCoverUrl ? "Selected Cover Image" : "No Cover Image Selected"}
                  </p>
                  <p className="text-[11px] text-gray-500">
                    Add attachments below and choose which one to set as the cover image, or upload directly.
                  </p>
                  {activeCoverUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setItemImage(null);
                        setSelectedCoverIndex(null);
                      }}
                      className="text-[11px] font-semibold text-red-600 hover:underline w-fit"
                    >
                      Clear cover image
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label={inventoryMode ? "Inventory Name *" : "Item Name *"}>
                <input
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder={inventoryMode ? "Enter inventory name" : "Enter item name"}
                  className={
                    nameAlreadyExists
                      ? `${inputClass} border-amber-400 focus:border-amber-500 focus:ring-amber-200`
                      : inputClass
                  }
                />
                {nameAlreadyExists && (
                  <p className="text-[11px] font-medium text-amber-800 mt-0.5">
                    Item already exists. Choose a different name.
                  </p>
                )}
              </Field>
              <Field label={inventoryMode ? "Subtitle" : "Item Subtitle"}>
                <input value={itemSubtitle} onChange={(e) => setItemSubtitle(e.target.value)} placeholder="Enter subtitle" className={inputClass} />
              </Field>
              <Field label="Revision">
                <input value={revision} onChange={(e) => setRevision(e.target.value)} placeholder={inventoryMode ? "Revision" : "Item revision"} className={inputClass} />
              </Field>
              <Field label={inventoryMode ? "Inventory Type" : "Item Type"}>
                <select
                  value={itemType}
                  onChange={(e) => setItemType(e.target.value)}
                  disabled={inventoryMode && inventoryCategory === ASSEMBLIES_COMPONENT_CATEGORY}
                  className={inputClass}
                >
                  {typeOptions.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </Field>
              {inventoryMode ? (
                <Field label="Category *">
                  <select
                    required
                    value={inventoryCategory}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    className={inputClass}
                  >
                    <option value="">Select inventory category</option>
                    {INVENTORY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </Field>
              ) : (
                <Field label="Location">
                  <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Storage location" className={inputClass} />
                </Field>
              )}
              {inventoryMode && isConsumables && (
                <>
                  <Field label="Group *">
                    <select
                      required
                      value={inventoryGroup}
                      onChange={(e) => {
                        setInventoryGroup(e.target.value);
                        if (e.target.value !== "Other") setInventoryGroupOther("");
                      }}
                      className={inputClass}
                    >
                      <option value="">Select group</option>
                      {CONSUMABLES_HARDWARE_GROUPS.map((g) => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                  </Field>
                  {inventoryGroup === "Other" && (
                    <Field label="Custom group *">
                      <input
                        required
                        value={inventoryGroupOther}
                        onChange={(e) => setInventoryGroupOther(e.target.value)}
                        placeholder="Enter group name"
                        className={inputClass}
                      />
                    </Field>
                  )}
                  <Field label="Reorder? *">
                    <select
                      required
                      value={consumablesReorderable}
                      onChange={(e) => setConsumablesReorderable(e.target.value)}
                      className={inputClass}
                    >
                      <option value="">Select an option</option>
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                    </select>
                    <p className="text-[10px] text-gray-500 mt-0.5">
                      Yes = appears in reusable items when completing a Job
                    </p>
                  </Field>
                </>
              )}
              {inventoryMode && isTooling && (
                <>
                  <Field label="Tool ID *">
                    <input
                      required
                      value={toolId}
                      onChange={(e) => setToolId(e.target.value)}
                      placeholder="Enter tool ID"
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Sub-type *">
                    <select
                      required
                      value={toolingSubtype}
                      onChange={(e) => {
                        setToolingSubtype(e.target.value);
                        if (e.target.value !== "Other") setToolingSubtypeOther("");
                      }}
                      className={inputClass}
                    >
                      <option value="">Select sub-type</option>
                      {TOOLING_SUBTYPES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </Field>
                  {toolingSubtype === "Other" && (
                    <Field label="Custom sub-type *">
                      <input
                        required
                        value={toolingSubtypeOther}
                        onChange={(e) => setToolingSubtypeOther(e.target.value)}
                        placeholder="Enter sub-type"
                        className={inputClass}
                      />
                    </Field>
                  )}
                  <Field label="Diameter">
                    <div className="relative">
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={toolingDiameter}
                        onChange={(e) => setToolingDiameter(e.target.value)}
                        placeholder="0"
                        className={`${inputClass} pr-10`}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                    </div>
                  </Field>
                  <Field label="Length">
                    <div className="relative">
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={toolingLength}
                        onChange={(e) => setToolingLength(e.target.value)}
                        placeholder="0"
                        className={`${inputClass} pr-10`}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                    </div>
                  </Field>
                  <Field label="Radius">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={toolingRadius}
                      onChange={(e) => setToolingRadius(e.target.value)}
                      placeholder="0"
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Reusable *">
                    <select
                      required
                      value={toolingRegrindable}
                      onChange={(e) => setToolingRegrindable(e.target.value)}
                      className={inputClass}
                    >
                      <option value="">Select an option</option>
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                    </select>
                    <p className="text-[10px] text-gray-500 mt-0.5">
                      Yes = appears when destroying an item / reporting tool breakage during a Job
                    </p>
                  </Field>
                </>
              )}
              {inventoryMode && isRawMaterial && (
                <>
                  <Field label="Material Form">
                    <select
                      required
                      value={materialForm}
                      onChange={(e) => {
                        setMaterialForm(e.target.value);
                        if (e.target.value !== "Round Bar" && e.target.value !== "Hollow Bar") {
                          setOuterDiameter("");
                          setInnerDiameter("");
                        }
                        if (e.target.value !== "Round Bar" && e.target.value !== "Hollow Bar" && e.target.value !== "Hex") {
                          setStockLength("");
                        }
                        if (e.target.value !== "Hex") {
                          setSectionProfile("");
                        }
                        if (e.target.value !== "Sheet" && e.target.value !== "Block") {
                          setWidth("");
                          setLength("");
                        }
                        if (e.target.value !== "Sheet") {
                          setThickness("");
                        }
                        if (e.target.value !== "Block") {
                          setHeight("");
                        }
                      }}
                      className={inputClass}
                    >
                      <option value="">Select material form</option>
                      {RAW_MATERIAL_FORMS.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </Field>
                  {materialForm === "Round Bar" || materialForm === "Hollow Bar" || materialForm === "Sheet" || materialForm === "Block" || materialForm === "Hex" ? (
                    <Field label="Material Grade">
                      <input
                        type="text"
                        placeholder="e.g 316L, EN8, 6082-T6"
                        value={materialGrade}
                        onChange={(e) => setMaterialGrade(e.target.value)}
                        className={inputClass}
                      />
                    </Field>
                  ) : (
                    <div />
                  )}
                  {materialForm === "Round Bar" && (
                    <>
                      <Field label="Outer Diameter">
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder="0"
                            value={outerDiameter}
                            onChange={(e) => setOuterDiameter(e.target.value)}
                            className={`${inputClass} pr-10`}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                        </div>
                      </Field>
                      <Field label="Stock Length">
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder="0"
                            value={stockLength}
                            onChange={(e) => setStockLength(e.target.value)}
                            className={`${inputClass} pr-10`}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                        </div>
                      </Field>
                    </>
                  )}
                  {materialForm === "Hollow Bar" && (
                    <>
                      <Field label="Outer Diameter">
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder="0"
                            value={outerDiameter}
                            onChange={(e) => setOuterDiameter(e.target.value)}
                            className={`${inputClass} pr-10`}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                        </div>
                      </Field>
                      <Field label="Inner Diameter">
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder="0"
                            value={innerDiameter}
                            onChange={(e) => setInnerDiameter(e.target.value)}
                            className={`${inputClass} pr-10`}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                        </div>
                      </Field>
                      <Field label="Stock Length">
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder="0"
                            value={stockLength}
                            onChange={(e) => setStockLength(e.target.value)}
                            className={`${inputClass} pr-10`}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                        </div>
                      </Field>
                      <div />
                    </>
                  )}
                  {materialForm === "Sheet" && (
                    <>
                      <Field label="Thickness">
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder="0"
                            value={thickness}
                            onChange={(e) => setThickness(e.target.value)}
                            className={`${inputClass} pr-10`}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                        </div>
                      </Field>
                      <Field label="Width">
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder="0"
                            value={width}
                            onChange={(e) => setWidth(e.target.value)}
                            className={`${inputClass} pr-10`}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                        </div>
                      </Field>
                      <Field label="Length">
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder="0"
                            value={length}
                            onChange={(e) => setLength(e.target.value)}
                            className={`${inputClass} pr-10`}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                        </div>
                      </Field>
                      <div />
                    </>
                  )}
                  {materialForm === "Block" && (
                    <>
                      <Field label="Length">
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder="0"
                            value={length}
                            onChange={(e) => setLength(e.target.value)}
                            className={`${inputClass} pr-10`}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                        </div>
                      </Field>
                      <Field label="Height">
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder="0"
                            value={height}
                            onChange={(e) => setHeight(e.target.value)}
                            className={`${inputClass} pr-10`}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                        </div>
                      </Field>
                      <Field label="Width">
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder="0"
                            value={width}
                            onChange={(e) => setWidth(e.target.value)}
                            className={`${inputClass} pr-10`}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                        </div>
                      </Field>
                      <div />
                    </>
                  )}
                  {materialForm === "Hex" && (
                    <>
                      <Field label="Section Profile">
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder="0"
                            value={sectionProfile}
                            onChange={(e) => setSectionProfile(e.target.value)}
                            className={`${inputClass} pr-10`}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                        </div>
                      </Field>
                      <Field label="Stock Length">
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder="0"
                            value={stockLength}
                            onChange={(e) => setStockLength(e.target.value)}
                            className={`${inputClass} pr-10`}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                        </div>
                      </Field>
                    </>
                  )}
                </>
              )}
              <Field label="Unit of Measure">
                <select value={unitOfMeasure} onChange={(e) => setUnitOfMeasure(e.target.value)} className={inputClass}>
                  {unitOptions.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </Field>
              <Field label="Status">
                <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass}>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </Field>
              <Field label="On-Hand Quantity">
                <input type="number" min={0} value={onHand} onChange={(e) => setOnHand(e.target.value)} className={inputClass} />
                <p className="text-[10px] text-gray-500 mt-0.5">Initial stock quantity</p>
              </Field>
              <Field label={isConsumables ? "Minimum Stock Level *" : "Minimum Stock Level"}>
                <input
                  type="number"
                  min={isConsumables ? 1 : 0}
                  required={isConsumables}
                  value={minStock}
                  onChange={(e) => setMinStock(e.target.value)}
                  className={inputClass}
                />
                <p className="text-[10px] text-gray-500 mt-0.5">
                  {isConsumables ? "Reorder point — alert when available stock falls below this" : "Safety stock level"}
                </p>
              </Field>
              <Field label="Lead Time (Days)">
                <input type="number" min={0} value={leadTime} onChange={(e) => setLeadTime(e.target.value)} placeholder="Days" className={inputClass} />
              </Field>
              {inventoryMode && (
                <Field label="Location">
                  <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Storage location" className={inputClass} />
                </Field>
              )}
            </div>

            {/* Drag & Drop Attachments Section */}
            <div className="space-y-2 pt-2 border-t border-gray-100">
              <div className="flex items-center justify-between">
                <label className="text-[12px] font-bold text-gray-800">
                  {inventoryMode ? "Inventory Attachments" : "Item Attachments"}
                </label>
                <span className="text-[11px] text-gray-500 font-medium">
                  {files.length} file{files.length === 1 ? "" : "s"} attached
                </span>
              </div>

              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const dropped = Array.from(e.dataTransfer.files || []);
                  handleFilesAdded(dropped);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`cursor-pointer border-2 border-dashed rounded-xl p-4 text-center transition-all ${isDragging
                    ? "border-[#A00000] bg-[#FFF5F5]"
                    : "border-gray-200 bg-gray-50/50 hover:bg-gray-50 hover:border-gray-300"
                  }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const picked = Array.from(e.target.files || []);
                    handleFilesAdded(picked);
                    e.target.value = "";
                  }}
                />
                <div className="flex flex-col items-center justify-center gap-1.5 pointer-events-none">
                  <div className="w-9 h-9 rounded-full bg-red-50 text-[#A00000] flex items-center justify-center">
                    <UploadCloud className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-semibold text-gray-700">
                    Drag & drop files here, or <span className="text-[#A00000] underline font-bold">browse</span>
                  </p>
                  <p className="text-[10px] text-gray-400">
                    Supports Images, PDF, CAD (STEP/STP), DOC, etc. Choose which image to use as cover below.
                  </p>
                </div>
              </div>

              {/* Attached Files List & Cover Selector */}
              {files.length > 0 && (
                <div className="space-y-1.5 mt-2 max-h-48 overflow-y-auto pr-1">
                  {files.map((file, idx) => {
                    const isImg = isImageFile(file);
                    const isCover = selectedCoverIndex === idx;
                    return (
                      <div
                        key={`${file.name}-${idx}`}
                        className={`flex items-center justify-between gap-3 p-2 rounded-lg border transition-all ${isCover
                            ? "border-[#A00000] bg-[#FFF8F8] shadow-sm"
                            : "border-gray-200 bg-white hover:bg-gray-50/70"
                          }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className="w-8 h-8 rounded border border-gray-200 bg-gray-100 flex items-center justify-center overflow-hidden shrink-0">
                            {isImg ? (
                              <img
                                src={URL.createObjectURL(file)}
                                alt=""
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <File className="w-4 h-4 text-gray-500" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-gray-800 truncate">{file.name}</p>
                            <p className="text-[10px] text-gray-400">{formatFileSize(file.size)}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {isCoverEligibleFile(file) && !inventoryMode && (
                            <button
                              type="button"
                              onClick={() => handleSetCover(idx)}
                              className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold transition-all ${isCover
                                  ? "bg-[#A00000] text-white shadow-sm"
                                  : "border border-gray-200 text-gray-600 hover:border-gray-400 bg-white"
                                }`}
                              title={isCover ? "Current item cover" : "Set as item cover"}
                            >
                              <Star className={`w-3 h-3 ${isCover ? "fill-white" : ""}`} />
                              {isCover ? "Cover" : "Use as Cover"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveFile(idx)}
                            className="p-1 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                            title="Remove attachment"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <Field label="Description">
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={inventoryMode ? "Inventory description" : "Item description"}
                className={`${inputClass} resize-none`}
              />
            </Field>

            {isBuyType && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-gray-100">
                <div className="sm:col-span-2">
                  <p className="text-sm font-bold text-gray-800">Supplier Details</p>
                </div>
                <div className="sm:col-span-2 relative" ref={vendorWrapRef}>
                  <Field label="Vendor Name">
                    <input
                      value={vendorName}
                      onChange={(e) => {
                        setVendorName(e.target.value);
                        setVendorId(null);
                        searchVendors(e.target.value);
                      }}
                      onFocus={() => vendorName.trim() && searchVendors(vendorName)}
                      placeholder="Search vendor…"
                      className={inputClass}
                    />
                  </Field>
                  {showVendors && vendorSuggestions.length > 0 && (
                    <div className="absolute z-10 left-0 right-0 top-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-40 overflow-y-auto">
                      {vendorSuggestions.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setVendorName(v.vendorName);
                            setVendorId(v.id);
                            setSpeciality(v.speciality || "");
                            setShowVendors(false);
                          }}
                        >
                          {v.vendorName}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <Field label="Per Unit Price *">
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={perUnitPrice}
                    onChange={(e) => setPerUnitPrice(e.target.value)}
                    placeholder="0.00"
                    className={inputClass}
                  />
                </Field>
              </div>
            )}

          </div>

          <div className="flex justify-end gap-2 px-5 py-4 border-t border-gray-100 shrink-0 bg-white rounded-b-2xl">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full text-sm font-medium text-gray-600 border border-gray-200 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || nameAlreadyExists}
              className="px-5 py-2 rounded-full text-sm font-semibold text-white bg-[#A00000] hover:bg-[#8A0000] disabled:opacity-50"
            >
              {saving ? "Saving…" : inventoryMode ? "Save Inventory" : "Save Item"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const inputClass =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none bg-white";

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => {
  const required = /\s*\*$/.test(label);
  const text = required ? label.replace(/\s*\*$/, "") : label;
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[12px] font-bold text-gray-800">
        {text}
        {required ? <span className="text-red-500"> *</span> : null}
      </label>
      {children}
    </div>
  );
};
