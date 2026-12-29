import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Box, FileText, Image as ImageIcon, File } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { FormHeroShell } from "../../components/forms/FormHeroShell";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
import { UnsavedChangesGuard } from "../../components/ui/UnsavedChangesGuard";
import { showSuccessToast } from "../../components/ui/CustomToast";
import { api } from "../../lib/api";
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
import { ItemDocuments } from "../../components/items/ItemDocuments";
import { ItemLinkedCustomersDirectory } from "../../components/items/ItemLinkedCustomersDirectory";
import { PdfThumbnail } from "../../components/shared/PdfThumbnail";
import { AuthenticatedImagePreview } from "../../components/shared/AuthenticatedImagePreview";
import {
  isPdfPathNormalized,
  isImagePathNormalized,
  mergeItemImageIntoDocumentFiles,
  normalizeUploadPath,
} from "../../lib/itemDetailUtils";

const STATUSES = ["Active", "Draft", "Archived"];
const BUY_TAGS = ["Material", "Tools", "Other"];

export const ItemForm: React.FC = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);
  const inventoryMode = searchParams.get("mode") === "inventory";

  const [isDirty, setIsDirty] = useState(false);
  const [initialLoading, setInitialLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);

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
  const [unitOfMeasure, setUnitOfMeasure] = useState("Pieces");
  const [onHand, setOnHand] = useState("0");
  const [minStock, setMinStock] = useState("0");
  const [leadTime, setLeadTime] = useState("");
  const [description, setDescription] = useState("");
  const [itemImage, setItemImage] = useState<string | null>(null);
  const [vendorName, setVendorName] = useState("");
  const [vendorId, setVendorId] = useState<number | null>(null);
  const [speciality, setSpeciality] = useState("");
  const [tag, setTag] = useState("");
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
  const [files, setFiles] = useState<File[]>([]);
  const [existingAttachments, setExistingAttachments] = useState<string[]>([]);
  const [nameAlreadyExists, setNameAlreadyExists] = useState(false);

  const [vendorSuggestions, setVendorSuggestions] = useState<Vendor[]>([]);
  const [showVendors, setShowVendors] = useState(false);
  const vendorWrapRef = useRef<HTMLDivElement>(null);

  const typeOptions = inventoryMode ? [...ITEM_TYPES_INVENTORY] : [...ITEM_TYPES_FINISHED];
  const isBuyType = ITEM_TYPES_BUY.includes(itemType as any);
  const isConsumables = inventoryCategory === CONSUMABLES_HARDWARE_CATEGORY;
  const isTooling = inventoryCategory === TOOLING_CATEGORY;
  const isRawMaterial = inventoryCategory === RAW_MATERIAL_CATEGORY;
  const unitOptions = isConsumables ? [...CONSUMABLES_HARDWARE_UOMS] : [...DEFAULT_INVENTORY_UOMS];

  const handleCategoryChange = (value: string) => {
    setIsDirty(true);
    setInventoryCategory(value);
    if (value === ASSEMBLIES_COMPONENT_CATEGORY) {
      setItemType("Buy Sell");
    }
    if (value) {
      setTag(""); // Category replaces legacy tags
    }
    if (value === CONSUMABLES_HARDWARE_CATEGORY) {
      setMaterialForm("");
      setMaterialGrade("");
      setOuterDiameter("");
      setInnerDiameter("");
      setStockLength("");
      setThickness("");
      setWidth("");
      setLength("");
      setHeight("");
      setSectionProfile("");
      setUnitOfMeasure((prev) =>
        (CONSUMABLES_HARDWARE_UOMS as readonly string[]).includes(prev) ? prev : "Each"
      );
      setToolId("");
      setToolingSubtype("");
      setToolingSubtypeOther("");
      setToolingDiameter("");
      setToolingLength("");
      setToolingRadius("");
      setToolingRegrindable("");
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
      setSectionProfile("");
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
      setSectionProfile("");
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

  useEffect(() => {
    if (!isEdit || !id) return;
    let cancelled = false;
    (async () => {
      setInitialLoading(true);
      try {
        const item = await itemService.getById(id);
        if (cancelled) return;
        let invQty = 0;
        try {
          const inv = await itemService.getInventory(id);
          invQty = Number(inv?.inventory?.quantityOnHand ?? inv?.quantityOnHand ?? item.inventory?.quantityOnHand ?? 0);
        } catch {
          invQty = item.inventory?.quantityOnHand ?? 0;
        }
        setItemName(item.itemName || "");
        setItemSubtitle(item.itemSubtitle || "");
        setPerUnitPrice(String(item.perUnitPrice ?? item.default_unit_price ?? ""));
        setItemType(item.item_type || (inventoryMode ? "Buy Only" : "Make Sell"));
        setRevision(item.revision || "");
        setStatus(item.status || "Active");
        setLocation(item.location || "");
        setInventoryCategory(item.inventory_category || "");
        setMaterialForm((item as any).material_form || "");
        setMaterialGrade(item.material_grade || "");
        setOuterDiameter(item.outer_diameter != null ? String(item.outer_diameter) : "");
        setInnerDiameter(item.inner_diameter != null ? String(item.inner_diameter) : "");
        setStockLength(item.stock_length != null ? String(item.stock_length) : "");
        setThickness((item as any).thickness != null ? String((item as any).thickness) : "");
        setWidth((item as any).width != null ? String((item as any).width) : "");
        setLength((item as any).length != null ? String((item as any).length) : "");
        setHeight((item as any).height != null ? String((item as any).height) : "");
        setSectionProfile((item as any).section_profile != null ? String((item as any).section_profile) : "");
        {
          const storedGroup = (item.inventory_group || "").trim();
          const isPresetGroup =
            storedGroup &&
            (CONSUMABLES_HARDWARE_GROUPS as readonly string[]).includes(storedGroup) &&
            storedGroup !== "Other";
          setInventoryGroup(isPresetGroup ? storedGroup : storedGroup ? "Other" : "");
          setInventoryGroupOther(isPresetGroup ? "" : storedGroup);
        }
        setToolId(item.tool_id || "");
        {
          const storedSubtype = (item.tooling_subtype || "").trim();
          const isPresetSubtype =
            storedSubtype &&
            (TOOLING_SUBTYPES as readonly string[]).includes(storedSubtype) &&
            storedSubtype !== "Other";
          setToolingSubtype(isPresetSubtype ? storedSubtype : storedSubtype ? "Other" : "");
          setToolingSubtypeOther(isPresetSubtype ? "" : storedSubtype);
        }
        setToolingDiameter(item.tooling_diameter != null ? String(item.tooling_diameter) : "");
        setToolingLength(item.tooling_length != null ? String(item.tooling_length) : "");
        setToolingRadius(item.tooling_radius != null ? String(item.tooling_radius) : "");
        setToolingRegrindable(
          item.tooling_regrindable == null ? "" : item.tooling_regrindable ? "yes" : "no"
        );
        setConsumablesReorderable(
          item.consumables_reorderable == null ? "" : item.consumables_reorderable ? "yes" : "no"
        );
        setUnitOfMeasure(item.unit_of_measure || "Pieces");
        setOnHand(String(invQty));
        setMinStock(String(item.minimum_stock_level ?? 0));
        setLeadTime(item.lead_time_days ? String(item.lead_time_days) : "");
        setDescription(item.description || "");
        setVendorName(item.vendorName || item.primaryVendorName || "");
        setVendorId(item.vendorId ?? item.primaryVendorId ?? null);
        setSpeciality(item.speciality || "");
        setTag(item.tags?.[0] || "");
        const atts = (Array.isArray(item.attachments) ? item.attachments : [])
          .map((a: any) => (typeof a === "string" ? a : a?.path || a?.filePath || "").toString().trim())
          .filter(Boolean);
        const cover = item.itemImage?.trim() || "";
        setExistingAttachments(
          mergeItemImageIntoDocumentFiles(
            atts.map((p) => ({ name: p.split("/").pop() || p, path: p })),
            cover
          ).map((f) => f.path)
        );
        setItemImage(cover || null);
      } catch (err: any) {
        toast.error(err?.message || "Failed to load item");
      } finally {
        if (!cancelled) setInitialLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, isEdit, inventoryMode]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (vendorWrapRef.current && !vendorWrapRef.current.contains(e.target as Node)) {
        setShowVendors(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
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
          if (res.exists && res.item) {
            const sameRecord = isEdit && id && String(res.item.id) === String(id);
            setNameAlreadyExists(!sameRecord);
          } else {
            setNameAlreadyExists(false);
          }
        })
        .catch(() => {
          if (!cancelled) setNameAlreadyExists(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [itemName, isEdit, id]);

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

  const buildFormData = () => {
    const fd = new FormData();
    fd.append("itemName", itemName);
    fd.append("itemSubtitle", itemSubtitle);
    fd.append("perUnitPrice", perUnitPrice || "0");
    fd.append(
      "item_type",
      inventoryCategory === ASSEMBLIES_COMPONENT_CATEGORY ? "Buy Sell" : itemType
    );
    if (inventoryMode) {
      fd.append("inventory_category", inventoryCategory);
      const groupValue =
        inventoryGroup === "Other" ? inventoryGroupOther.trim() : inventoryGroup;
      fd.append("inventory_group", isConsumables ? groupValue : "");
      if (isTooling) {
        fd.append("tool_id", toolId);
        const subtypeValue =
          toolingSubtype === "Other" ? toolingSubtypeOther.trim() : toolingSubtype;
        fd.append("tooling_subtype", subtypeValue);
        fd.append("tooling_diameter", toolingDiameter);
        fd.append("tooling_length", toolingLength);
        fd.append("tooling_radius", toolingRadius);
        fd.append("tooling_regrindable", toolingRegrindable === "yes" ? "true" : "false");
      } else {
        fd.append("tool_id", "");
        fd.append("tooling_subtype", "");
        fd.append("tooling_regrindable", "false");
      }
      if (isConsumables) {
        fd.append("consumables_reorderable", consumablesReorderable === "yes" ? "true" : "false");
      } else {
        fd.append("consumables_reorderable", "false");
      }
      if (isRawMaterial) {
        fd.append("material_form", materialForm);
        if (materialForm === "Round Bar") {
          fd.append("material_grade", materialGrade);
          fd.append("outer_diameter", outerDiameter);
          fd.append("inner_diameter", "");
          fd.append("stock_length", stockLength);
          fd.append("thickness", "");
          fd.append("width", "");
          fd.append("length", "");
        } else if (materialForm === "Hollow Bar") {
          fd.append("material_grade", materialGrade);
          fd.append("outer_diameter", outerDiameter);
          fd.append("inner_diameter", innerDiameter);
          fd.append("stock_length", stockLength);
          fd.append("thickness", "");
          fd.append("width", "");
          fd.append("length", "");
        } else if (materialForm === "Sheet" || materialForm === "Sheet / Plate") {
          fd.append("material_grade", materialGrade);
          fd.append("outer_diameter", "");
          fd.append("inner_diameter", "");
          fd.append("stock_length", "");
          fd.append("thickness", thickness);
          fd.append("width", width);
          fd.append("length", length);
          fd.append("height", "");
        } else if (materialForm === "Block" || materialForm === "Billet / Block / Flat") {
          fd.append("material_grade", materialGrade);
          fd.append("outer_diameter", "");
          fd.append("inner_diameter", "");
          fd.append("stock_length", "");
          fd.append("section_profile", "");
          fd.append("thickness", "");
          fd.append("width", width);
          fd.append("length", length);
          fd.append("height", height);
        } else if (materialForm === "Hex" || materialForm === "Hex / Profile Bar" || materialForm === "Hex / Structural Profile") {
          fd.append("material_grade", materialGrade);
          fd.append("outer_diameter", "");
          fd.append("inner_diameter", "");
          fd.append("stock_length", stockLength);
          fd.append("section_profile", sectionProfile);
          fd.append("thickness", "");
          fd.append("width", "");
          fd.append("length", "");
          fd.append("height", "");
        } else {
          fd.append("material_grade", "");
          fd.append("outer_diameter", "");
          fd.append("inner_diameter", "");
          fd.append("stock_length", "");
          fd.append("section_profile", "");
          fd.append("thickness", "");
          fd.append("width", "");
          fd.append("length", "");
          fd.append("height", "");
        }
      } else {
        fd.append("material_form", "");
        fd.append("material_grade", "");
        fd.append("outer_diameter", "");
        fd.append("inner_diameter", "");
        fd.append("stock_length", "");
        fd.append("section_profile", "");
        fd.append("thickness", "");
        fd.append("width", "");
        fd.append("length", "");
        fd.append("height", "");
      }
    }
    fd.append("revision", revision);
    fd.append("status", status);
    fd.append("location", location);
    fd.append("unit_of_measure", unitOfMeasure);
    fd.append("onHand", onHand || "0");
    fd.append("quantityOnHand", onHand || "0");
    fd.append("minimum_stock_level", minStock || "0");
    fd.append("lead_time_days", leadTime);
    fd.append("description", description);
    if (itemImage) fd.append("itemImage", itemImage);

    if (isBuyType) {
      fd.append("vendorId", vendorId ? String(vendorId) : "");
      fd.append("vendorName", vendorName || "");
      fd.append("speciality", speciality || "");
      // Tags are legacy-only; any inventory category clears them.
      fd.append("tags", inventoryCategory ? "" : tag);
    }

    if (isEdit) {
      fd.append("attachments", JSON.stringify(existingAttachments));
    }

    if (files.length > 0) {
      files.forEach((f) => fd.append("files", f));
    }
    return fd;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) {
      toast.error(inventoryMode ? "Inventory name is required" : "Item name is required");
      return;
    }
    // New inventory requires category; legacy edits may leave it empty.
    if (inventoryMode && !isEdit && !inventoryCategory) {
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
    if (
      inventoryMode &&
      isConsumables &&
      consumablesReorderable !== "yes" &&
      consumablesReorderable !== "no"
    ) {
      toast.error("Reorder Yes/No is required for Consumables & Hardware");
      return;
    }
    if (inventoryMode && isRawMaterial && !materialForm) {
      toast.error("Material Form is required for Raw Material");
      return;
    }
    if (nameAlreadyExists) {
      toast.error("Item already exists");
      return;
    }
    const executeSave = async () => {
      setSaving(true);
      try {
        const fd = buildFormData();
        if (isEdit && id) {
          const updated = await itemService.update(id, fd);
          setIsDirty(false);
          const linked = updated?.linkedCustomers as { customerName: string; keyword: string }[] | undefined;
          if (linked?.length) {
            showSuccessToast(
              `Item updated · linked to ${linked.map((c) => `${c.customerName} (${c.keyword})`).join(", ")}`
            );
          } else {
            showSuccessToast("Item updated successfully");
          }
          setTimeout(() => navigate(`/items/view/${id}`), 0);
        } else {
          const created = await itemService.create(fd);
          setIsDirty(false);
          const linked = created?.linkedCustomers as { customerName: string; keyword: string }[] | undefined;
          if (linked?.length) {
            showSuccessToast(
              `Item created · linked to ${linked.map((c) => `${c.customerName} (${c.keyword})`).join(", ")}`
            );
          } else {
            showSuccessToast("Item created successfully");
          }
          const newId = created?.item?.id;
          setTimeout(() => navigate(newId ? `/items/view/${newId}` : `/items`), 0);
        }
      } catch (err: any) {
        if (err?.response?.status === 409 && err?.response?.data?.isDuplicate) {
          setNameAlreadyExists(true);
          toast.error("Item already exists");
          return;
        }
        toast.error(err?.response?.data?.message || "Failed to save item");
      } finally {
        setSaving(false);
      }
    };

    await executeSave();
  };

  if (initialLoading) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex-1 flex items-center justify-center min-h-[50vh]">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout hideHeader>
      <UnsavedChangesGuard isDirty={isDirty} />
      <FormHeroShell
        breadcrumbs={[
          { label: "DASHBOARD", href: "/customers" },
          { label: inventoryMode ? "INVENTORY" : "ITEMS", href: inventoryMode ? "/inventory" : "/items" },
        ]}
        title={isEdit ? (inventoryMode ? "Edit Inventory" : "Edit Item") : inventoryMode ? "Add Inventory" : "Add Item"}
        subtitle={
          inventoryMode
            ? "Raw materials, tools, consumables & buy stock (Buy Only / Buy Lot Tracked / Buy Sell)"
            : "Manufactured products (Make Sell / Make Only)"
        }
        historyEntityType={isEdit ? (inventoryMode ? "inventory" : "item") : undefined}
        historyEntityId={isEdit && id ? Number(id) : undefined}
      >
        <TagGatedSection entityType={inventoryMode ? "inventory" : "item"} sectionKey={inventoryMode ? "inventory_stock_levels" : "item_details_summary"} entityId={isEdit && id ? Number(id) : null}>
        <form onSubmit={handleSubmit} onChangeCapture={() => setIsDirty(true)} className="w-full flex flex-col gap-6 pb-24 relative">

          {/* Main Card */}
          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
            {/* Header */}
            <div className="px-8 py-6 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-[#F3F4F6] flex items-center justify-center text-gray-700">
                  <Box size={20} />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-gray-900 tracking-tight">
                    {inventoryMode ? "Inventory Information" : "Item Information"}
                  </h2>
                  <p className="text-sm text-gray-500 mt-0.5">Basic details and specifications</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate(inventoryMode ? "/inventory" : "/items")}
                  className="px-6 py-2 text-[15px] font-medium text-gray-700 bg-white border border-gray-100 rounded-full hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || nameAlreadyExists}
                  style={{ boxShadow: "0px 0px 11px 4px #FF1111 inset" }}
                  className="px-8 py-2 text-[15px] font-medium text-white bg-[#A00000] rounded-full hover:bg-[#8A0000] transition-colors disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save"}
                </button>
              </div>
            </div>

            {/* Profile Picture Upload */}
            <div className="p-8 pb-0">
              <div className="flex flex-col sm:flex-row items-center gap-6 pb-6 border-b border-gray-100">
                <div className="flex-shrink-0 relative">
                  <div className="w-24 h-24 rounded-full border-4 border-white shadow-md overflow-hidden bg-gray-50 flex items-center justify-center">
                    {(() => {
                      const effectiveCover = (() => {
                        if (itemImage) return normalizeUploadPath(itemImage);
                        if (existingAttachments && existingAttachments.length > 0) {
                          for (const p of existingAttachments) {
                            const norm = normalizeUploadPath(p);
                            if (norm) return norm;
                          }
                        }
                        if (files && files.length > 0) {
                          const localFile = files.find((f) => /\.pdf$/i.test(f.name) || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(f.name)) || files[0];
                          if (localFile) return URL.createObjectURL(localFile);
                        }
                        return null;
                      })();

                      if (!effectiveCover) return <ImageIcon className="w-8 h-8 text-gray-400" />;
                      if (isPdfPathNormalized(effectiveCover)) {
                        return <PdfThumbnail url={effectiveCover} width={96} height={96} className="w-full h-full object-cover" />;
                      }
                      if (isImagePathNormalized(effectiveCover)) {
                        return <AuthenticatedImagePreview url={effectiveCover} title={inventoryMode ? "Inventory" : "Item"} fit="cover" className="w-full h-full" />;
                      }
                      return (
                        <div className="flex h-full w-full items-center justify-center bg-gray-100">
                          <File className="w-8 h-8 text-gray-400" />
                        </div>
                      );
                    })()}
                  </div>
                </div>
                <div className="flex-1">
                  <h3 className="text-[14px] font-bold text-gray-800">{inventoryMode ? "Cover Image" : "Item Picture"}</h3>
                  <p className="text-[13px] text-gray-500 mt-0.5">
                    {inventoryMode
                      ? "Upload an image for this inventory record."
                      : "Upload a picture for this item. Used in dashboards and catalogs."}
                  </p>
                  <div className="mt-3 flex items-center gap-3">
                    <label className="cursor-pointer px-4 py-1.5 bg-[#A00000] text-white text-xs font-medium rounded-full hover:bg-[#8A0000] transition-colors inline-block">
                      Upload File
                      <input
                        type="file"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;

                          const uploadData = new FormData();
                          uploadData.append("entityType", "item");
                          uploadData.append("file", file);
                          try {
                            const res = await api.post("/api/uploads", uploadData, {
                              headers: { "Content-Type": "multipart/form-data" }
                            });
                            const uploadedPath = res.data.filePath;
                            const fullPath = (!uploadedPath.startsWith('http') && !uploadedPath.startsWith('/'))
                              ? `/uploads/${uploadedPath}`
                              : uploadedPath;

                            setItemImage(fullPath);
                            setIsDirty(true);
                          } catch (err) {
                            console.error("Upload failed", err);
                            toast.error("Failed to upload file");
                          } finally {
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>
                    {itemImage && (
                      <button
                        type="button"
                        onClick={() => {
                          setItemImage(null);
                          setIsDirty(true);
                        }}
                        className="px-4 py-1.5 bg-gray-100 text-gray-600 text-xs font-medium rounded-full hover:bg-gray-200 transition-colors inline-block"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Content Grid */}
            <div className="p-8">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">

                {/* Row 1 */}
                <div>
                  <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                    {inventoryMode ? "Inventory Name" : "Item Name"} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={inventoryMode ? "Enter inventory name" : "Enter item name"}
                    value={itemName}
                    onChange={(e) => {
                      setIsDirty(true);
                      setItemName(e.target.value);
                    }}
                    className={`w-full rounded-xl border px-4 py-3 text-sm focus:ring-1 focus:outline-none transition-colors ${
                      nameAlreadyExists
                        ? "border-amber-400 focus:border-amber-500 focus:ring-amber-200"
                        : "border-gray-200 focus:border-[#A00000] focus:ring-[#A00000]"
                    }`}
                  />
                  {nameAlreadyExists && (
                    <p className="mt-1.5 text-xs font-medium text-amber-800">
                      Item already exists. Choose a different name.
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                    {inventoryMode ? "Subtitle" : "Item Subtitle"}
                  </label>
                  <input
                    type="text"
                    placeholder="Enter subtitle"
                    value={itemSubtitle}
                    onChange={(e) => setItemSubtitle(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors"
                  />
                </div>

                {/* Row 2: Type | Category (inventory) or Location (items) */}
                <div>
                  <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                    {inventoryMode ? "Inventory Type" : "Item Type"}
                  </label>
                  <select
                    value={itemType}
                    onChange={(e) => setItemType(e.target.value)}
                    disabled={inventoryMode && inventoryCategory === ASSEMBLIES_COMPONENT_CATEGORY}
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white disabled:bg-gray-50 disabled:text-gray-600"
                  >
                    {typeOptions.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                {inventoryMode ? (
                  <div>
                    <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                      Category {!isEdit && <span className="text-red-500">*</span>}
                    </label>
                    <select
                      required={!isEdit}
                      value={inventoryCategory}
                      onChange={(e) => handleCategoryChange(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                    >
                      <option value="">Select inventory category</option>
                      {INVENTORY_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-[13px] font-bold text-gray-800 mb-1.5">Location</label>
                    <input
                      type="text"
                      placeholder="Enter location"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors"
                    />
                  </div>
                )}

                {inventoryMode && isConsumables && (
                  <>
                    <div>
                      <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                        Group <span className="text-red-500">*</span>
                      </label>
                      <select
                        required
                        value={inventoryGroup}
                        onChange={(e) => {
                          setIsDirty(true);
                          setInventoryGroup(e.target.value);
                          if (e.target.value !== "Other") setInventoryGroupOther("");
                        }}
                        className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                      >
                        <option value="">Select group</option>
                        {CONSUMABLES_HARDWARE_GROUPS.map((g) => (
                          <option key={g} value={g}>{g}</option>
                        ))}
                      </select>
                    </div>
                    {inventoryGroup === "Other" && (
                      <div>
                        <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                          Custom group <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="Enter group name"
                          value={inventoryGroupOther}
                          onChange={(e) => {
                            setIsDirty(true);
                            setInventoryGroupOther(e.target.value);
                          }}
                          className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                        Reorder? <span className="text-red-500">*</span>
                      </label>
                      <select
                        required
                        value={consumablesReorderable}
                        onChange={(e) => {
                          setIsDirty(true);
                          setConsumablesReorderable(e.target.value);
                        }}
                        className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                      >
                        <option value="">Select an option</option>
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                      </select>
                      <p className="text-[10px] text-gray-500 mt-0.5">
                        Yes = appears in reusable items when completing a Job
                      </p>
                    </div>
                  </>
                )}

                {inventoryMode && isTooling && (
                  <>
                    <div>
                      <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                        Tool ID <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Enter tool ID"
                        value={toolId}
                        onChange={(e) => {
                          setIsDirty(true);
                          setToolId(e.target.value);
                        }}
                        className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                        Sub-type <span className="text-red-500">*</span>
                      </label>
                      <select
                        required
                        value={toolingSubtype}
                        onChange={(e) => {
                          setIsDirty(true);
                          setToolingSubtype(e.target.value);
                          if (e.target.value !== "Other") setToolingSubtypeOther("");
                        }}
                        className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                      >
                        <option value="">Select sub-type</option>
                        {TOOLING_SUBTYPES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    {toolingSubtype === "Other" && (
                      <div>
                        <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                          Custom sub-type <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="Enter sub-type"
                          value={toolingSubtypeOther}
                          onChange={(e) => {
                            setIsDirty(true);
                            setToolingSubtypeOther(e.target.value);
                          }}
                          className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-[13px] font-bold text-gray-800 mb-1.5">Diameter</label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          placeholder="0"
                          value={toolingDiameter}
                          onChange={(e) => {
                            setIsDirty(true);
                            setToolingDiameter(e.target.value);
                          }}
                          className="w-full rounded-xl border border-gray-200 px-4 py-3 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[13px] font-bold text-gray-800 mb-1.5">Length</label>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          placeholder="0"
                          value={toolingLength}
                          onChange={(e) => {
                            setIsDirty(true);
                            setToolingLength(e.target.value);
                          }}
                          className="w-full rounded-xl border border-gray-200 px-4 py-3 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[13px] font-bold text-gray-800 mb-1.5">Radius</label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        placeholder="0"
                        value={toolingRadius}
                        onChange={(e) => {
                          setIsDirty(true);
                          setToolingRadius(e.target.value);
                        }}
                        className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                        Reusable <span className="text-red-500">*</span>
                      </label>
                      <select
                        required
                        value={toolingRegrindable}
                        onChange={(e) => {
                          setIsDirty(true);
                          setToolingRegrindable(e.target.value);
                        }}
                        className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                      >
                        <option value="">Select an option</option>
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                      </select>
                      <p className="text-[10px] text-gray-500 mt-0.5">
                        Yes = appears when destroying an item / reporting tool breakage during a Job
                      </p>
                    </div>
                  </>
                )}

                {inventoryMode && isRawMaterial && (
                  <>
                    <div>
                      <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                        Material Form <span className="text-red-500">*</span>
                      </label>
                      <select
                        required
                        value={materialForm}
                        onChange={(e) => {
                          setIsDirty(true);
                          setMaterialForm(e.target.value);
                          if (e.target.value !== "Round Bar" && e.target.value !== "Hollow Bar" && e.target.value !== "Sheet" && e.target.value !== "Block" && e.target.value !== "Hex") {
                            setMaterialGrade("");
                            setOuterDiameter("");
                            setInnerDiameter("");
                            setStockLength("");
                            setSectionProfile("");
                            setThickness("");
                            setWidth("");
                            setLength("");
                            setHeight("");
                          }
                        }}
                        className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                      >
                        <option value="">Select material form</option>
                        {RAW_MATERIAL_FORMS.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>
                    {materialForm === "Round Bar" || materialForm === "Hollow Bar" || materialForm === "Sheet" || materialForm === "Block" || materialForm === "Hex" ? (
                      <div>
                        <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                          Material Grade
                        </label>
                        <input
                          type="text"
                          placeholder="e.g 316L, EN8, 6082-T6"
                          value={materialGrade}
                          onChange={(e) => {
                            setIsDirty(true);
                            setMaterialGrade(e.target.value);
                          }}
                          className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                        />
                      </div>
                    ) : (
                      <div />
                    )}
                    {materialForm === "Round Bar" && (
                      <>
                        <div>
                          <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                            Outer Diameter
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder="0"
                              value={outerDiameter}
                              onChange={(e) => {
                                setIsDirty(true);
                                setOuterDiameter(e.target.value);
                              }}
                              className="w-full rounded-xl border border-gray-200 px-4 py-3 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                            Stock Length
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder="0"
                              value={stockLength}
                              onChange={(e) => {
                                setIsDirty(true);
                                setStockLength(e.target.value);
                              }}
                              className="w-full rounded-xl border border-gray-200 px-4 py-3 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                        </div>
                      </>
                    )}
                    {materialForm === "Hollow Bar" && (
                      <>
                        <div>
                          <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                            Outer Diameter
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder="0"
                              value={outerDiameter}
                              onChange={(e) => {
                                setIsDirty(true);
                                setOuterDiameter(e.target.value);
                              }}
                              className="w-full rounded-xl border border-gray-200 px-4 py-3 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                            Inner Diameter
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder="0"
                              value={innerDiameter}
                              onChange={(e) => {
                                setIsDirty(true);
                                setInnerDiameter(e.target.value);
                              }}
                              className="w-full rounded-xl border border-gray-200 px-4 py-3 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                            Stock Length
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder="0"
                              value={stockLength}
                              onChange={(e) => {
                                setIsDirty(true);
                                setStockLength(e.target.value);
                              }}
                              className="w-full rounded-xl border border-gray-200 px-4 py-3 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                        </div>
                      </>
                    )}
                    {materialForm === "Sheet" && (
                      <>
                        <div>
                          <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                            Thickness
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder="0"
                              value={thickness}
                              onChange={(e) => {
                                setIsDirty(true);
                                setThickness(e.target.value);
                              }}
                              className="w-full rounded-xl border border-gray-200 px-4 py-3 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                            Width
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder="0"
                              value={width}
                              onChange={(e) => {
                                setIsDirty(true);
                                setWidth(e.target.value);
                              }}
                              className="w-full rounded-xl border border-gray-200 px-4 py-3 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                            Length
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder="0"
                              value={length}
                              onChange={(e) => {
                                setIsDirty(true);
                                setLength(e.target.value);
                              }}
                              className="w-full rounded-xl border border-gray-200 px-4 py-3 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                        </div>
                      </>
                    )}
                    {materialForm === "Block" && (
                      <>
                        <div>
                          <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                            Length
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder="0"
                              value={length}
                              onChange={(e) => {
                                setIsDirty(true);
                                setLength(e.target.value);
                              }}
                              className="w-full rounded-xl border border-gray-200 px-4 py-3 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                            Height
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder="0"
                              value={height}
                              onChange={(e) => {
                                setIsDirty(true);
                                setHeight(e.target.value);
                              }}
                              className="w-full rounded-xl border border-gray-200 px-4 py-3 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                            Width
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder="0"
                              value={width}
                              onChange={(e) => {
                                setIsDirty(true);
                                setWidth(e.target.value);
                              }}
                              className="w-full rounded-xl border border-gray-200 px-4 py-3 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                        </div>
                        <div />
                      </>
                    )}
                    {materialForm === "Hex" && (
                      <>
                        <div>
                          <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                            Section Profile
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder="0"
                              value={sectionProfile}
                              onChange={(e) => {
                                setIsDirty(true);
                                setSectionProfile(e.target.value);
                              }}
                              className="w-full rounded-xl border border-gray-200 px-4 py-3 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                            Stock Length
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder="0"
                              value={stockLength}
                              onChange={(e) => {
                                setIsDirty(true);
                                setStockLength(e.target.value);
                              }}
                              className="w-full rounded-xl border border-gray-200 px-4 py-3 pr-10 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                        </div>
                      </>
                    )}
                  </>
                )}

                {/* Row 3 */}
                <div>
                  <label className="block text-[13px] font-bold text-gray-800 mb-1.5">Unit of Measure</label>
                  <select
                    value={unitOfMeasure}
                    onChange={(e) => setUnitOfMeasure(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                  >
                    {unitOptions.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[13px] font-bold text-gray-800 mb-1.5">Revision</label>
                  <input
                    type="text"
                    placeholder={inventoryMode ? "Revision" : "Item revision"}
                    value={revision}
                    onChange={(e) => setRevision(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors"
                  />
                </div>

                {/* Row 4 */}
                <div>
                  <label className="block text-[13px] font-bold text-gray-800 mb-1.5">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[13px] font-bold text-gray-800 mb-1.5">On-Hand Quantity</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={onHand}
                    onChange={(e) => setOnHand(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors"
                  />
                  <p className="text-xs text-gray-500 mt-1.5">Initial stock quantity</p>
                </div>

                {/* Row 5 */}
                <div>
                  <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                    Minimum Stock Level {isConsumables && <span className="text-red-500">*</span>}
                  </label>
                  <input
                    type="number"
                    min={isConsumables ? 1 : 0}
                    required={isConsumables}
                    placeholder="0"
                    value={minStock}
                    onChange={(e) => setMinStock(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors"
                  />
                  <p className="text-xs text-gray-500 mt-1.5">
                    {isConsumables
                      ? "Reorder point — alert when available stock falls below this"
                      : "Safety stock level"}
                  </p>
                </div>
                <div>
                  <label className="block text-[13px] font-bold text-gray-800 mb-1.5">Lead Time (Days)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Days"
                    value={leadTime}
                    onChange={(e) => setLeadTime(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors"
                  />
                  <p className="text-xs text-gray-500 mt-1.5">Supplier lead time in days</p>
                </div>

                {/* Row 6 */}
                {inventoryMode ? (
                  <div>
                    <label className="block text-[13px] font-bold text-gray-800 mb-1.5">Location</label>
                    <input
                      type="text"
                      placeholder="Storage location"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-[13px] font-bold text-gray-800 mb-1.5">Item Description</label>
                    <textarea
                      rows={4}
                      placeholder="special instruction"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors resize-none"
                    />
                  </div>
                )}

                {inventoryMode && (
                  <div className="md:col-span-2">
                    <label className="block text-[13px] font-bold text-gray-800 mb-1.5">Item Description</label>
                    <textarea
                      rows={4}
                      placeholder="special instruction"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors resize-none"
                    />
                  </div>
                )}

                {/* Vendor Details (Only if Buy item / inventory mode) */}
                {isBuyType && (
                  <>
                    <div className="col-span-1 md:col-span-2 pt-6 border-t border-gray-100 mt-2">
                      <h3 className="text-[15px] font-bold text-gray-800">Supplier Details</h3>
                    </div>
                    <div ref={vendorWrapRef} className="relative">
                      <label className="block text-[13px] font-bold text-gray-800 mb-1.5">Vendor Name</label>
                      <input
                        type="text"
                        placeholder="Search vendor..."
                        value={vendorName}
                        onChange={(e) => {
                          setVendorName(e.target.value);
                          setVendorId(null);
                          searchVendors(e.target.value);
                        }}
                        onFocus={() => vendorName && searchVendors(vendorName)}
                        className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors"
                      />
                      {showVendors && vendorSuggestions.length > 0 && (
                        <div className="absolute z-20 top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-lg max-h-48 overflow-y-auto">
                          {vendorSuggestions.map((v) => (
                            <button
                              key={v.id}
                              type="button"
                              className="w-full text-left px-3 py-3 hover:bg-gray-50 border-b border-gray-50 last:border-0 flex items-center gap-3 transition-colors"
                              onClick={() => {
                                setVendorName(v.vendorName);
                                setVendorId(v.id);
                                setSpeciality(v.speciality || "");
                                setShowVendors(false);
                              }}
                            >
                              <div className="w-10 h-10 rounded-full overflow-hidden bg-gray-100 flex-shrink-0 flex items-center justify-center border border-gray-200">
                                {v.profilePicture ? (
                                  <img src={v.profilePicture} alt={v.vendorName} className="w-full h-full object-cover" />
                                ) : (
                                  <span className="text-gray-500 font-bold text-sm uppercase">
                                    {v.vendorName?.substring(0, 2) || "V"}
                                  </span>
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-[14px] font-bold text-gray-900 truncate">{v.vendorName}</p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="text-[12px] text-gray-500 truncate">{v.emailAddress || v.phoneNo || "-"}</p>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="block text-[13px] font-bold text-gray-800 mb-1.5">
                        Per Unit Price <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        placeholder="£ 0.00"
                        value={perUnitPrice}
                        onChange={(e) => setPerUnitPrice(e.target.value)}
                        className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors"
                      />
                    </div>
                    {!inventoryCategory && (
                      <div>
                        <label className="block text-[13px] font-bold text-gray-800 mb-1.5">Classification Tag</label>
                        <select
                          value={tag}
                          onChange={(e) => setTag(e.target.value)}
                          className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none transition-colors bg-white"
                        >
                          <option value="">Select tag</option>
                          {BUY_TAGS.map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                        <p className="text-[10px] text-gray-500 mt-0.5">
                          Legacy only. Selecting a Category removes tags.
                        </p>
                      </div>
                    )}
                  </>
                )}

              </div>
            </div>
          </div>

          {/* Documents Card */}
          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden mb-8">
            <div className="px-8 py-6 border-b border-gray-100 flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-[#FFF0F0] flex items-center justify-center text-[#A00000]">
                <FileText size={20} />
              </div>
              <div>
                <h2 className="text-xl font-bold text-gray-900 tracking-tight">Documents & Files</h2>
                <p className="text-sm text-gray-500 mt-0.5">Attachments</p>
              </div>
            </div>
            <div className="p-8">
              <ItemDocuments
                files={files}
                existingAttachments={existingAttachments}
                currentCoverImage={itemImage}
                onSetCoverImage={(path) => {
                  setItemImage(path);
                  setIsDirty(true);
                  toast.success(`Cover image set to ${path.split("/").pop()}`);
                }}
                onRemoveExisting={(pathToRemove) => {
                  setExistingAttachments((prev) => prev.filter((p) => p !== pathToRemove));
                  if (itemImage === pathToRemove) setItemImage(null);
                  setIsDirty(true);
                }}
                onChange={(newFiles) => {
                  setFiles(newFiles);
                  setIsDirty(true);
                }}
              />
            </div>
          </div>

          {isEdit && id ? <ItemLinkedCustomersDirectory itemId={id} /> : null}

          {/* Bottom action bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pt-2 pb-8 gap-4 mt-4 bg-transparent">
            <div className="w-full sm:flex-1 order-3 sm:order-1 flex items-center justify-start">
              <div className="text-[12px] text-gray-500 flex items-center gap-1">
                <span className="text-red-500">*</span> Required fields marked with *
              </div>
            </div>

            <div className="w-full sm:flex-1 flex justify-center sm:justify-end gap-3 order-2 sm:order-3">
              <button
                type="button"
                onClick={() => navigate(inventoryMode ? "/inventory" : "/items")}
                className="flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-white border border-gray-200 text-gray-700 text-sm font-bold hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || nameAlreadyExists}
                className="flex items-center justify-center gap-2 px-8 py-2.5 rounded-lg bg-[#A00000] text-white text-sm font-bold hover:bg-[#8A0000] transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm whitespace-nowrap"
              >
                {saving ? "Saving..." : inventoryMode ? "Create Inventory →" : "Create Item →"}
              </button>
            </div>
          </div>

        </form>
        </TagGatedSection>
      </FormHeroShell>
    </DashboardLayout>
  );
};
