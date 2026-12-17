import React, { useEffect, useRef, useState } from "react";
import { Image as ImageIcon, UploadCloud, X, Trash2, Star } from "lucide-react";
import { AttachmentPreview } from "../shared/AttachmentPreview";
import { AuthenticatedImagePreview } from "../shared/AuthenticatedImagePreview";
import { PdfThumbnail } from "../shared/PdfThumbnail";
import { catalogItemMediaFiles, isPdfPathNormalized, normalizeUploadPath, resolveItemSummaryPreview } from "../../lib/itemDetailUtils";
import type { CatalogDocumentFile } from "../../lib/itemDetailUtils";
import toast from "react-hot-toast";
import { api } from "../../lib/api";
import { uploadFilesForNewInventoryItem } from "../../lib/itemUploadFormData";
import { itemService } from "../../api/itemService";
import { inventoryV2GroupService, type MaterialGroupCheck } from "../../api/inventoryV2GroupService";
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
import {
  isMaterialGradeRequired,
  rawMaterialFormOptionLabel,
  buildV2GroupCreateBody,
  buildV2GroupCheckParams,
  buildV2SizeCheckParams,
  inventoryV2FlatDuplicateMessage,
  rawMaterialGroupExistsHint,
  resolveNameForDuplicateCheck,
  resolveSubmitItemName,
  rawFieldsFromGroupParentItem,
  showInventoryNameField,
  useV2RawMaterialGroupFlow,
  useV2ToolingGroupFlow,
  buildV2ToolingGroupCheckParams,
  buildV2ToolingSizeCheckParams,
  buildV2ToolingCreateBody,
  toolingFieldsFromGroupParentItem,
  resolveGroupParentDescriptionForModal,
  v2GroupParentLabel,
} from "./createItemModalV2.logic";
import {
  inv2FieldInputClass,
  inv2FieldSelectClass,
  inv2GhostButtonClass,
  inv2PrimaryButtonClass,
  inv2LockedFieldClass,
  inv2LockedSelectClass,
  preventWheelOnNumberInput,
} from "../../pages/inventory-v2/inventoryV2Ui";

const STATUSES = ["Active", "Draft", "Archived"];

const BASE_INPUT_CLASS =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000] focus:outline-none bg-white";

interface Props {
  open: boolean;
  mode: "items" | "items-v2" | "inventory" | "inventory-v2";
  /** Open modal directly in add-size mode for this v2 group parent. */
  addSizeParentId?: number | null;
  /** Inventory v2 grade hub: pre-fill raw material grade when adding a new material form. */
  presetMaterialGrade?: string | null;
  presetMaterialForm?: string | null;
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

export const CreateItemModalV2: React.FC<Props> = ({
  open,
  mode,
  addSizeParentId = null,
  presetMaterialGrade = null,
  presetMaterialForm = null,
  onClose,
  onCreated,
  initialValues,
}) => {
  const inventoryMode = mode === "inventory" || mode === "inventory-v2";
  const inventoryV2 = mode === "inventory-v2";
  const itemsV2 = mode === "items-v2";
  /** Shared Inventory v2 / Items v2 create modal chrome (fields unchanged per mode). */
  const v2ModalUi = inventoryV2 || itemsV2;
  const typeOptions = inventoryMode ? [...ITEM_TYPES_INVENTORY] : [...ITEM_TYPES_FINISHED];

  const [saving, setSaving] = useState(false);
  const [nameAlreadyExists, setNameAlreadyExists] = useState(false);
  const [groupCheck, setGroupCheck] = useState<MaterialGroupCheck | null>(null);
  const [sizeAlreadyExists, setSizeAlreadyExists] = useState(false);
  const [groupDialogOpen, setGroupDialogOpen] = useState(false);
  const [groupApiError, setGroupApiError] = useState<string | null>(null);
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
  const [parentMediaFiles, setParentMediaFiles] = useState<CatalogDocumentFile[]>([]);
  const [selectedCoverIndex, setSelectedCoverIndex] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [vendorSuggestions, setVendorSuggestions] = useState<Vendor[]>([]);
  const [showVendors, setShowVendors] = useState(false);
  const vendorWrapRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingFileUrlsRef = useRef<Map<string, string>>(new Map());

  const pendingFileKey = (file: File) => `${file.name}:${file.size}:${file.lastModified}`;

  const getPendingFilePreviewUrl = (file: File) => {
    const key = pendingFileKey(file);
    const existing = pendingFileUrlsRef.current.get(key);
    if (existing) return existing;
    const url = URL.createObjectURL(file);
    pendingFileUrlsRef.current.set(key, url);
    return url;
  };

  const revokePendingFilePreviewUrl = (file: File) => {
    const key = pendingFileKey(file);
    const url = pendingFileUrlsRef.current.get(key);
    if (!url) return;
    URL.revokeObjectURL(url);
    pendingFileUrlsRef.current.delete(key);
  };

  const revokeAllPendingFilePreviewUrls = () => {
    for (const url of pendingFileUrlsRef.current.values()) {
      URL.revokeObjectURL(url);
    }
    pendingFileUrlsRef.current.clear();
  };

  const isBuyType = ITEM_TYPES_BUY.includes(itemType as (typeof ITEM_TYPES_BUY)[number]);
  const isConsumables = inventoryCategory === CONSUMABLES_HARDWARE_CATEGORY;
  const isTooling = inventoryCategory === TOOLING_CATEGORY;
  const isRawMaterial = inventoryCategory === RAW_MATERIAL_CATEGORY;
  const isHexMaterial = isRawMaterial && materialForm === "Hex";
  const unitOptions = isConsumables ? [...CONSUMABLES_HARDWARE_UOMS] : [...DEFAULT_INVENTORY_UOMS];
  const v2Inventory = inventoryV2 && inventoryMode;
  const makeItemsV2Form = itemsV2 && !inventoryMode;
  const fieldClass = v2ModalUi ? inv2FieldInputClass : BASE_INPUT_CLASS;
  const selectClass = v2ModalUi ? inv2FieldSelectClass : fieldClass;
  const showNameField = showInventoryNameField(inventoryV2, inventoryCategory);
  const gradeRequired = isMaterialGradeRequired(inventoryV2, inventoryCategory);
  const v2GroupFlow = useV2RawMaterialGroupFlow(inventoryV2, inventoryCategory);
  const v2ToolingFlow = useV2ToolingGroupFlow(inventoryV2, inventoryCategory);
  const toolingFields = {
    toolId,
    toolingSubtype,
    toolingSubtypeOther,
    toolingLength,
    toolingDiameter,
    toolingRadius,
    toolingRegrindable,
  };
  const v2GroupOrToolingFlow = v2GroupFlow || v2ToolingFlow;
  const rawFields = {
    materialForm,
    materialGrade,
    outerDiameter,
    innerDiameter,
    stockLength,
    thickness,
    width,
    length,
    height,
    sectionProfile,
  };
  const addSizeFromParent = v2Inventory && Boolean(addSizeParentId);
  const addSizeMode =
    v2GroupOrToolingFlow &&
    Boolean((addSizeParentId && groupCheck?.parentId) || (groupCheck?.exists && groupCheck.parentId));
  const addSizeUi = addSizeFromParent || addSizeMode;
  const toolingIdentityLocked = isTooling && (addSizeUi || (v2ToolingFlow && Boolean(groupCheck?.exists)));
  const groupParentLabel = v2GroupParentLabel(
    groupCheck?.locked ?? null,
    materialGrade,
    materialForm
  );
  const effectiveRawFields = rawFields;

  const clearRawMaterialFields = () => {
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
  };

  const handleMaterialFormChange = (value: string) => {
    setMaterialForm(value);
    if (inventoryV2) {
      setMaterialGrade("");
    }
    if (value !== "Round Bar" && value !== "Hollow Bar") {
      setOuterDiameter("");
      setInnerDiameter("");
    }
    if (value !== "Round Bar" && value !== "Hollow Bar" && value !== "Hex") {
      setStockLength("");
    }
    if (value !== "Hex") {
      setSectionProfile("");
    }
    if (value !== "Sheet" && value !== "Block") {
      setWidth("");
      setLength("");
    }
    if (value !== "Sheet") {
      setThickness("");
    }
    if (value !== "Block") {
      setHeight("");
    }
    setGroupCheck(null);
    setSizeAlreadyExists(false);
  };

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
      if (inventoryV2) {
        setItemName("");
        clearRawMaterialFields();
      }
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
      const removed = prev[indexToRemove];
      if (removed) revokePendingFilePreviewUrl(removed);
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
    setParentMediaFiles([]);
    setSelectedCoverIndex(null);
    setVendorName("");
    setVendorId(null);
    setSpeciality("");
    revokeAllPendingFilePreviewUrls();
    setFiles([]);
    setVendorSuggestions([]);
    setShowVendors(false);
    setNameAlreadyExists(false);
    setGroupCheck(null);
    setSizeAlreadyExists(false);
    setGroupDialogOpen(false);
    setGroupApiError(null);
    clearRawMaterialFields();
  };

  useEffect(() => {
    if (!open) return;
    resetForm();
  }, [open, inventoryMode]);

  useEffect(() => {
    if (!open || !inventoryV2 || !addSizeParentId) return;
    let cancelled = false;
    (async () => {
      try {
        const parent = await itemService.getById(addSizeParentId);
        if (cancelled) return;
        if (!parent.is_group && !parent.isGroup) {
          toast.error("Invalid inventory group for adding a size");
          return;
        }
        const parentCat = String(parent.inventory_category || "").trim();
        if (parentCat === TOOLING_CATEGORY) {
          setInventoryCategory(TOOLING_CATEGORY);
          setItemType("Buy Only");
          const tf = toolingFieldsFromGroupParentItem(parent, TOOLING_SUBTYPES);
          setToolId(tf.toolId);
          setToolingSubtype(tf.toolingSubtype);
          setToolingSubtypeOther(tf.toolingSubtypeOther);
          setToolingRegrindable(tf.toolingRegrindable);
          setToolingLength("");
          setToolingDiameter("");
          setToolingRadius("");
          if (parent.itemName) setItemName(String(parent.itemName));
        } else {
          setInventoryCategory(RAW_MATERIAL_CATEGORY);
          setItemType("Buy Only");
          const f = rawFieldsFromGroupParentItem(parent);
          setMaterialForm(f.materialForm);
          setMaterialGrade(f.materialGrade);
          setOuterDiameter(f.outerDiameter || "");
          setInnerDiameter(f.innerDiameter || "");
          setSectionProfile(f.sectionProfile);
          setThickness(f.thickness);
          setStockLength("");
          setWidth("");
          setLength("");
          setHeight("");
        }
        if (parent.perUnitPrice != null && Number(parent.perUnitPrice) > 0) {
          setPerUnitPrice(String(parent.perUnitPrice));
        }
        if (parent.vendorId) setVendorId(parent.vendorId);
        if (parent.vendorName) setVendorName(parent.vendorName);
        if (parent.unit_of_measure) setUnitOfMeasure(parent.unit_of_measure);
        if (parent.minimum_stock_level != null) setMinStock(String(parent.minimum_stock_level));
        const sharedDescription = await resolveGroupParentDescriptionForModal(parent, {
          getGroupContext: inventoryV2GroupService.getGroupContext,
          getItemById: itemService.getById,
        });
        setDescription(sharedDescription);
        if (parent.revision) setRevision(String(parent.revision));
        if (parent.location) setLocation(String(parent.location));
        if (parent.status) setStatus(String(parent.status));
        if (parent.lead_time_days != null && Number(parent.lead_time_days) > 0) {
          setLeadTime(String(parent.lead_time_days));
        }
        if (parent.speciality) setSpeciality(String(parent.speciality));
        const media = catalogItemMediaFiles(parent);
        setParentMediaFiles(media);
        setItemImage(parent.itemImage || null);
        if (parentCat === TOOLING_CATEGORY) {
          const tf = toolingFieldsFromGroupParentItem(parent, TOOLING_SUBTYPES);
          const params = buildV2ToolingGroupCheckParams(tf);
          if (params) {
            const res = await inventoryV2GroupService.checkGroup(params);
            if (!cancelled) {
              setGroupCheck({
                ...res,
                exists: true,
                parentId: res.parentId ?? addSizeParentId,
              });
              setGroupApiError(null);
            }
          }
        } else {
          const f = rawFieldsFromGroupParentItem(parent);
          const params = buildV2GroupCheckParams(f);
          if (params) {
            const res = await inventoryV2GroupService.checkGroup(params);
            if (!cancelled) {
              setGroupCheck({
                ...res,
                exists: true,
                parentId: res.parentId ?? addSizeParentId,
              });
              setGroupApiError(null);
            }
          }
        }
      } catch {
        if (!cancelled) toast.error("Could not load inventory group");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, inventoryV2, addSizeParentId]);

  useEffect(() => {
    if (!open || !addSizeUi || addSizeParentId) return;
    const pid = groupCheck?.parentId;
    if (!pid) return;
    let cancelled = false;
    (async () => {
      try {
        const parent = await itemService.getById(pid);
        if (cancelled) return;
        const media = catalogItemMediaFiles(parent);
        setParentMediaFiles(media);
        setItemImage(parent.itemImage || null);
        const sharedDescription = await resolveGroupParentDescriptionForModal(parent, {
          getGroupContext: inventoryV2GroupService.getGroupContext,
          getItemById: itemService.getById,
        });
        if (sharedDescription) setDescription(sharedDescription);
      } catch {
        /* optional */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, addSizeUi, addSizeParentId, groupCheck?.parentId]);

  useEffect(() => {
    if (!open || !addSizeUi) return;
    const sizes = groupCheck?.sizes;
    if (!sizes?.length) return;
    const last = sizes[sizes.length - 1];
    let cancelled = false;
    (async () => {
      try {
        const sizeItem = await itemService.getById(last.id);
        if (cancelled) return;
        const prefill = rawFieldsFromGroupParentItem(sizeItem);
        if (prefill.outerDiameter) setOuterDiameter(prefill.outerDiameter);
        if (prefill.innerDiameter) setInnerDiameter(prefill.innerDiameter);
        if (prefill.stockLength) setStockLength(prefill.stockLength);
        if (prefill.sectionProfile) setSectionProfile(prefill.sectionProfile);
        if (prefill.thickness) setThickness(prefill.thickness);
        if (prefill.width) setWidth(prefill.width);
        if (prefill.length) setLength(prefill.length);
        if (prefill.height) setHeight(prefill.height);
      } catch {
        /* optional convenience prefill */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, addSizeUi, groupCheck?.sizes]);

  useEffect(() => {
    if (!open || !inventoryV2 || addSizeParentId) return;
    const grade = presetMaterialGrade?.trim();
    const form = presetMaterialForm?.trim();
    if (!grade) return;
    setInventoryCategory(RAW_MATERIAL_CATEGORY);
    setMaterialGrade(grade);
    if (form) setMaterialForm(form);
  }, [open, inventoryV2, addSizeParentId, presetMaterialGrade, presetMaterialForm]);

  useEffect(() => {
    if (!open) return;
    if (v2GroupFlow) {
      setNameAlreadyExists(false);
      const locked = buildV2GroupCheckParams(rawFields);
      if (!locked) {
        setGroupCheck(null);
        return;
      }
      let cancelled = false;
      const timer = setTimeout(() => {
        inventoryV2GroupService
          .checkGroup(locked)
          .then((res) => {
            if (cancelled) return;
            setGroupCheck(res);
            setGroupApiError(null);
          })
          .catch((err) => {
            if (!cancelled) {
              setGroupCheck(null);
              const msg = err?.response?.data?.message;
              const status = err?.response?.status;
              if (status === 404 && String(msg || "").toLowerCase().includes("not enabled")) {
                setGroupApiError("Inventory v2 groups are disabled (INVENTORY_V2_GROUPS_ENABLED).");
              } else if (status === 400 && msg) {
                setGroupApiError(msg);
              } else if (status !== 401) {
                setGroupApiError(msg || "Could not check material group. Restart the API after pulling latest backend code.");
              } else {
                setGroupApiError(null);
              }
            }
          });
      }, 300);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }
    if (v2ToolingFlow) {
      setNameAlreadyExists(false);
      const locked = buildV2ToolingGroupCheckParams(toolingFields, itemName);
      if (!locked) {
        setGroupCheck(null);
        return;
      }
      let cancelled = false;
      const timer = setTimeout(() => {
        inventoryV2GroupService
          .checkGroup(locked)
          .then((res) => {
            if (cancelled) return;
            setGroupCheck(res);
            setGroupApiError(null);
          })
          .catch((err) => {
            if (!cancelled) {
              setGroupCheck(null);
              const msg = err?.response?.data?.message;
              const status = err?.response?.status;
              if (status === 404 && String(msg || "").toLowerCase().includes("not enabled")) {
                setGroupApiError("Inventory v2 groups are disabled (INVENTORY_V2_GROUPS_ENABLED).");
              } else if (status === 400 && msg) {
                setGroupApiError(msg);
              } else if (status !== 401) {
                setGroupApiError(msg || "Could not check tooling group. Restart the API after pulling latest backend code.");
              } else {
                setGroupApiError(null);
              }
            }
          });
      }, 300);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }
    const trimmed = resolveNameForDuplicateCheck(
      inventoryV2,
      inventoryCategory,
      itemName,
      materialGrade
    );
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
  }, [
    open,
    itemName,
    materialGrade,
    inventoryV2,
    inventoryCategory,
    v2GroupFlow,
    v2ToolingFlow,
    materialForm,
    outerDiameter,
    innerDiameter,
    stockLength,
    thickness,
    width,
    length,
    height,
    sectionProfile,
    toolId,
    toolingSubtype,
    toolingSubtypeOther,
  ]);

  useEffect(() => {
    if (!open || !groupCheck?.exists || !groupCheck.defaults) return;
    const d = groupCheck.defaults;
    if (!addSizeParentId) {
      if (d.perUnitPrice > 0) setPerUnitPrice(String(d.perUnitPrice));
      if (d.vendorId) setVendorId(d.vendorId);
      if (d.vendorName) setVendorName(d.vendorName);
      if (d.unit_of_measure) setUnitOfMeasure(d.unit_of_measure);
      if (d.minimum_stock_level > 0) setMinStock(String(d.minimum_stock_level));
    }
    const sharedDesc = d.description?.trim();
    if (sharedDesc) setDescription(sharedDesc);
    const sharedRev = d.revision?.trim();
    if (sharedRev && !revision.trim()) setRevision(sharedRev);
  }, [open, groupCheck?.exists, groupCheck?.defaults, groupCheck?.parentId, addSizeParentId]);

  useEffect(() => {
    if (!open || !v2ToolingFlow || !groupCheck?.exists || addSizeParentId) return;
    if (groupCheck.displayName?.trim()) {
      setItemName(groupCheck.displayName.trim());
    }
  }, [open, v2ToolingFlow, groupCheck?.exists, groupCheck?.displayName, addSizeParentId]);

  useEffect(() => {
    if (!open || (!v2GroupFlow && !v2ToolingFlow)) {
      setSizeAlreadyExists(false);
      return;
    }
    const sizeParams = v2ToolingFlow
      ? buildV2ToolingSizeCheckParams(toolingFields, itemName)
      : buildV2SizeCheckParams(effectiveRawFields);
    if (!sizeParams) {
      setSizeAlreadyExists(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      inventoryV2GroupService
        .checkSize(sizeParams)
        .then((res) => {
          if (cancelled) return;
          setSizeAlreadyExists(Boolean(res.exists));
        })
        .catch(() => {
          if (!cancelled) setSizeAlreadyExists(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    open,
    v2GroupFlow,
    v2ToolingFlow,
    materialForm,
    materialGrade,
    outerDiameter,
    innerDiameter,
    stockLength,
    thickness,
    width,
    length,
    height,
    sectionProfile,
    toolId,
    toolingSubtype,
    toolingSubtypeOther,
    toolingLength,
    toolingDiameter,
    toolingRadius,
    toolingRegrindable,
    itemName,
  ]);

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
    fd.append(
      "itemName",
      resolveSubmitItemName(inventoryV2, inventoryCategory, itemName, materialGrade)
    );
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
    let resolvedAttachmentPaths: string[] = [];
    if (files.length > 0) {
      try {
        const media = await uploadFilesForNewInventoryItem(
          files,
          selectedCoverIndex,
          itemImage,
          async (form) => {
            const res = await api.post("/api/uploads", form);
            return res.data;
          }
        );
        resolvedImage = media.itemImage;
        resolvedAttachmentPaths = media.attachments;
      } catch (uploadErr) {
        console.warn("Failed to pre-upload cover file:", uploadErr);
      }
    }

    if (resolvedImage) fd.append("itemImage", resolvedImage);
    if (inventoryV2) fd.append("inventory_v2_listed", "true");
    if (itemsV2) fd.append("items_v2_listed", "true");
    if (vendorId) fd.append("vendorId", String(vendorId));
    if (vendorName) fd.append("vendorName", vendorName);
    if (speciality) fd.append("speciality", speciality);
    const attachmentPaths = [
      ...(initialValues?.attachments || []).filter(Boolean),
      ...resolvedAttachmentPaths,
    ];
    if (attachmentPaths.length > 0) fd.append("attachments", JSON.stringify(attachmentPaths));
    files.forEach((f, idx) => {
      if (f.size <= 0) return;
      if (resolvedAttachmentPaths.length > 0) return;
      if (resolvedImage && selectedCoverIndex !== null && idx === selectedCoverIndex) return;
      fd.append("files", f);
    });
    return fd;
  };

  const resolveV2CreateMediaExtras = async (): Promise<Record<string, string>> => {
    if (!files.length) {
      const cover = itemImage?.trim();
      if (cover) return { itemImage: normalizeUploadPath(cover) || cover };
      return {};
    }
    const media = await uploadFilesForNewInventoryItem(
      files,
      selectedCoverIndex,
      itemImage,
      async (form) => {
        const res = await api.post("/api/uploads", form);
        return res.data;
      }
    );
    const extras: Record<string, string> = {};
    if (media.itemImage) extras.itemImage = media.itemImage;
    if (media.attachments.length) extras.attachments = JSON.stringify(media.attachments);
    return extras;
  };

  const submitV2RawMaterial = async (addToExistingGroup: boolean) => {
    setSaving(true);
    try {
      let mediaExtras: Record<string, string> = {};
      try {
        mediaExtras = await resolveV2CreateMediaExtras();
      } catch (err: unknown) {
        const msg =
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          "Failed to upload attachments";
        toast.error(msg);
        return;
      }
      const body = buildV2GroupCreateBody(
        effectiveRawFields,
        {
          perUnitPrice: perUnitPrice || "0",
          onHand: String(Math.max(0, Math.round(Number(onHand) || 0))),
          minimum_stock_level: minStock || "0",
          vendorId,
          vendorName,
          status,
          location,
          unit_of_measure: unitOfMeasure,
          description,
          revision: revision.trim() || null,
          ...mediaExtras,
        },
        groupCheck?.locked
      );
      let data: any;
      const parentId = addSizeParentId ?? groupCheck?.parentId;
      if (addToExistingGroup || addSizeMode || addSizeFromParent) {
        if (!parentId) {
          toast.error("Could not resolve material group. Adjust dimensions and try again.");
          return;
        }
        try {
          data = await inventoryV2GroupService.addSize(parentId, body);
        } catch (err: any) {
          if (err?.response?.data?.code === "SIZE_EXISTS") {
            setSizeAlreadyExists(true);
            toast.error("This size already exists for this material group");
            return;
          }
          throw err;
        }
      } else {
        try {
          data = await inventoryV2GroupService.createGroupWithSize(body);
        } catch (err: any) {
          if (err?.response?.status === 409 && err?.response?.data?.code === "GROUP_EXISTS") {
            const lockedParams = buildV2GroupCheckParams(effectiveRawFields);
            if (lockedParams) {
              const refreshed = await inventoryV2GroupService.checkGroup(lockedParams);
              setGroupCheck(refreshed);
            } else {
              setGroupCheck({
                exists: true,
                parentId: err.response.data.parentId,
                groupKey: groupCheck?.groupKey || "",
                displayName: groupCheck?.displayName || "",
                locked: groupCheck?.locked ?? null,
                defaults: groupCheck?.defaults ?? null,
                sizes: groupCheck?.sizes || [],
              });
            }
            setGroupDialogOpen(true);
            return;
          }
          if (err?.response?.data?.code === "SIZE_EXISTS") {
            setSizeAlreadyExists(true);
            toast.error("This size already exists for this material group");
            return;
          }
          throw err;
        }
      }
      showSuccessToast("Inventory size created successfully");
      onCreated(data?.size ?? data);
      onClose();
      setGroupDialogOpen(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to create inventory size");
    } finally {
      setSaving(false);
    }
  };

  const submitV2Tooling = async (addToExistingGroup: boolean) => {
    setSaving(true);
    try {
      let mediaExtras: Record<string, string> = {};
      try {
        mediaExtras = await resolveV2CreateMediaExtras();
      } catch (err: unknown) {
        const msg =
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          "Failed to upload attachments";
        toast.error(msg);
        return;
      }
      const body = buildV2ToolingCreateBody(
        toolingFields,
        {
          perUnitPrice: perUnitPrice || "0",
          onHand: String(Math.max(0, Math.round(Number(onHand) || 0))),
          minimum_stock_level: minStock || "0",
          vendorId,
          vendorName,
          status,
          location,
          unit_of_measure: unitOfMeasure,
          description,
          revision: revision.trim() || null,
          inventory_v2_listed: true,
          ...mediaExtras,
        },
        itemName
      );
      let data: any;
      const parentId = addSizeParentId ?? groupCheck?.parentId;
      if (addToExistingGroup || addSizeMode || addSizeFromParent) {
        if (!parentId) {
          toast.error("Could not resolve tooling group. Adjust dimensions and try again.");
          return;
        }
        try {
          data = await inventoryV2GroupService.addSize(parentId, body);
        } catch (err: any) {
          if (err?.response?.data?.code === "SIZE_EXISTS") {
            setSizeAlreadyExists(true);
            toast.error("This size already exists for this tooling group");
            return;
          }
          throw err;
        }
      } else {
        try {
          data = await inventoryV2GroupService.createGroupWithSize(body);
        } catch (err: any) {
          if (err?.response?.status === 409 && err?.response?.data?.code === "GROUP_EXISTS") {
            const lockedParams = buildV2ToolingGroupCheckParams(toolingFields, itemName);
            if (lockedParams) {
              const refreshed = await inventoryV2GroupService.checkGroup(lockedParams);
              setGroupCheck(refreshed);
            } else {
              setGroupCheck({
                exists: true,
                parentId: err.response.data.parentId,
                groupKey: groupCheck?.groupKey || "",
                displayName: groupCheck?.displayName || "",
                locked: groupCheck?.locked ?? null,
                defaults: groupCheck?.defaults ?? null,
                sizes: groupCheck?.sizes || [],
              });
            }
            setGroupDialogOpen(true);
            return;
          }
          if (err?.response?.data?.code === "SIZE_EXISTS") {
            setSizeAlreadyExists(true);
            toast.error("This size already exists for this tooling group");
            return;
          }
          throw err;
        }
      }
      showSuccessToast("Inventory size created successfully");
      onCreated(data?.size ?? data);
      onClose();
      setGroupDialogOpen(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to create tooling size");
    } finally {
      setSaving(false);
    }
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
        toast.error(inventoryV2FlatDuplicateMessage());
        return;
      }
      toast.error(err?.response?.data?.message || (inventoryMode ? "Failed to create inventory" : "Failed to create item"));
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (gradeRequired && !materialGrade.trim()) {
      toast.error("Material grade is required for Raw Material");
      return;
    }
    if (showNameField && !itemName.trim()) {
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
    if (inventoryMode && isTooling && !toolId.trim() && !itemName.trim()) {
      toast.error("Enter a tool ID or inventory name for Tooling");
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
    if (isBuyType && !addSizeUi && !perUnitPrice.trim()) {
      toast.error(inventoryMode ? "Per unit price is required for inventory" : "Per unit price is required for buy items");
      return;
    }
    if (v2GroupFlow) {
      if (sizeAlreadyExists) {
        toast.error("This size already exists for this material group");
        return;
      }
      const sizeParams = buildV2SizeCheckParams(effectiveRawFields);
      if (!sizeParams) {
        toast.error(
          addSizeUi
            ? "Enter outer diameter and stock length (greater than zero) for this size"
            : "Enter all required dimensions for this material form"
        );
        return;
      }
      if (addSizeParentId || (groupCheck?.exists && groupCheck.parentId)) {
        await submitV2RawMaterial(true);
        return;
      }
      await submitV2RawMaterial(false);
      return;
    }
    if (v2ToolingFlow) {
      if (sizeAlreadyExists) {
        toast.error("This size already exists for this tooling group");
        return;
      }
      const sizeParams = buildV2ToolingSizeCheckParams(toolingFields, itemName);
      if (!sizeParams) {
        toast.error(
          addSizeUi
            ? "Enter sub-type and reusable; size dimensions (length, diameter, radius) are all optional"
            : "Enter sub-type, reusable, and inventory name or tool ID"
        );
        return;
      }
      if (addSizeParentId || (groupCheck?.exists && groupCheck.parentId)) {
        await submitV2Tooling(true);
        return;
      }
      await submitV2Tooling(false);
      return;
    }
    if (nameAlreadyExists) {
      toast.error(inventoryV2FlatDuplicateMessage());
      return;
    }
    await submitCreate();
  };

  const selectedCoverFile = selectedCoverIndex !== null ? files[selectedCoverIndex] : null;
  const activeCoverUrl =
    itemImage ||
    (selectedCoverFile
      ? getPendingFilePreviewUrl(selectedCoverFile)
      : null);
  const activeCoverIsPdf = selectedCoverFile
    ? isPdfFile(selectedCoverFile)
    : Boolean(itemImage && (isPdfPathNormalized(itemImage) || /\.pdf$/i.test(itemImage)));

  const addSizeCoverPreview = addSizeUi
    ? resolveItemSummaryPreview({ itemImage, documentFiles: parentMediaFiles })
    : null;

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6">
      <div
        className={`bg-white rounded-2xl shadow-2xl w-full max-h-[min(92vh,900px)] flex flex-col animate-in fade-in zoom-in-95 duration-200 ${
          v2ModalUi ? "max-w-5xl" : "max-w-3xl"
        }`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-item-modal-title"
      >
        {v2ModalUi ? (
          <div className="flex items-start justify-between gap-4 px-5 py-4 bg-[#A00000] shrink-0 rounded-t-2xl">
            <div className="min-w-0">
              <h2 id="create-item-modal-title" className="text-lg font-bold text-white">
                {inventoryMode
                  ? addSizeUi
                    ? "Add inventory size"
                    : "Add Inventory"
                  : "Add Item"}
              </h2>
              {!addSizeUi && (
                <p className="text-xs text-white/90 mt-0.5">
                  {inventoryMode
                    ? "Raw materials, tools, consumables & buy stock (Buy Only / Buy Lot Tracked / Buy Sell)"
                    : "Manufactured products (Make Sell / Make Only)"}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full text-white/90 hover:text-white hover:bg-white/10 shrink-0"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 shrink-0">
            <div>
              <h2 id="create-item-modal-title" className="text-lg font-bold text-gray-900">
                {inventoryMode ? "Add Inventory" : "Add Item"}
              </h2>
              {!addSizeMode && (
                <p className="text-xs text-gray-500 mt-0.5">
                  {inventoryMode
                    ? "Raw materials, tools, consumables & buy stock (Buy Only / Buy Lot Tracked / Buy Sell)"
                    : "Manufactured products (Make Sell / Make Only)"}
                </p>
              )}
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
                disabled={
                  saving ||
                  (!v2GroupFlow && nameAlreadyExists) ||
                  (v2GroupOrToolingFlow && sizeAlreadyExists)
                }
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
        )}

        {groupApiError && (
          <p className="mx-5 mt-2 text-xs text-red-700 font-medium shrink-0">{groupApiError}</p>
        )}

        <form
          id="create-item-form"
          onSubmit={handleSubmit}
          onWheelCapture={preventWheelOnNumberInput}
          className="flex flex-col flex-1 min-h-0"
        >
          <div className="px-5 py-4 space-y-4 overflow-y-auto flex-1">
            {/* Top Cover Image Indicator */}
            {!inventoryMode && (
              <div
                className={`flex flex-wrap items-center gap-4 p-3 border rounded-xl ${
                  v2ModalUi ? "border-[#E4E4E4] bg-white" : "bg-gray-50/70 border-gray-100"
                }`}
              >
                <div className="w-16 h-16 rounded-xl border border-gray-200 bg-white overflow-hidden flex items-center justify-center shrink-0 shadow-sm relative group">
                  {addSizeCoverPreview?.variant === "image" ? (
                    <AuthenticatedImagePreview
                      url={addSizeCoverPreview.path}
                      title="Material group cover"
                      fit="cover"
                      className="w-full h-full"
                    />
                  ) : addSizeCoverPreview ? (
                    <AttachmentPreview
                      path={addSizeCoverPreview.path}
                      name={addSizeCoverPreview.name}
                      showName={false}
                      showHoverPreview={false}
                      thumbnailClassName="w-full h-full"
                    />
                  ) : activeCoverUrl ? (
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
                  {(addSizeCoverPreview || activeCoverUrl) && (
                    <div className="absolute bottom-0 inset-x-0 bg-black/60 text-[9px] text-white font-bold text-center py-0.5">
                      Cover
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-1 min-w-0">
                  <p className="text-xs font-bold text-gray-800">
                    {addSizeCoverPreview || activeCoverUrl ? "Selected Cover Image" : "No Cover Image Selected"}
                  </p>
                  <p className="text-[11px] text-gray-500">
                    {addSizeUi
                      ? "Cover and attachments come from the material group. Sizes share the parent files."
                      : "Add attachments below and choose which one to set as the cover image, or upload directly."}
                  </p>
                  {activeCoverUrl && !addSizeUi && (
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

            <div
              className={`grid grid-cols-1 gap-3 ${
                makeItemsV2Form ? "sm:grid-cols-2" : "sm:grid-cols-2"
              }`}
            >
              {v2Inventory && (
                <Field label="Category *">
                  <select
                    required
                    value={inventoryCategory}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    disabled={addSizeUi || (v2ToolingFlow && Boolean(inventoryCategory))}
                    className={
                      addSizeUi || (v2ToolingFlow && Boolean(inventoryCategory))
                        ? inv2LockedSelectClass
                        : selectClass
                    }
                  >
                    <option value="">Select inventory category</option>
                    {INVENTORY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </Field>
              )}
              {showNameField && (
                <div className={makeItemsV2Form ? "sm:col-span-2" : undefined}>
                  <Field label={inventoryMode ? "Inventory Name *" : "Item Name *"}>
                    <input
                      required={showNameField}
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                      readOnly={addSizeUi || (v2ToolingFlow && Boolean(groupCheck?.exists))}
                      placeholder={inventoryMode ? "Enter inventory name" : "Enter item name"}
                      className={
                        addSizeUi || (v2ToolingFlow && Boolean(groupCheck?.exists))
                          ? inv2LockedFieldClass
                          : nameAlreadyExists
                            ? `${fieldClass} border-amber-400 focus:border-amber-500 focus:ring-amber-200`
                            : fieldClass
                      }
                    />
                    {nameAlreadyExists && (
                      <p className="text-[11px] font-medium text-amber-800 mt-0.5">
                        {v2Inventory ? inventoryV2FlatDuplicateMessage() : "Item already exists. Choose a different name."}
                      </p>
                    )}
                  </Field>
                </div>
              )}
              {!v2Inventory && !makeItemsV2Form && (inventoryMode || showNameField) && (
                <Field label={inventoryMode ? "Subtitle" : "Item Subtitle"}>
                  <input value={itemSubtitle} onChange={(e) => setItemSubtitle(e.target.value)} placeholder="Enter subtitle" className={fieldClass} />
                </Field>
              )}
              {!v2Inventory && !makeItemsV2Form && (
                <Field label="Revision">
                  <input value={revision} onChange={(e) => setRevision(e.target.value)} placeholder={inventoryMode ? "Revision" : "Item revision"} className={fieldClass} />
                </Field>
              )}
              {!v2Inventory && !makeItemsV2Form && (
                <Field label={inventoryMode ? "Inventory Type" : "Item Type"}>
                  <select
                    value={itemType}
                    onChange={(e) => setItemType(e.target.value)}
                    disabled={inventoryMode && inventoryCategory === ASSEMBLIES_COMPONENT_CATEGORY}
                    className={selectClass}
                  >
                    {typeOptions.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </Field>
              )}
              {makeItemsV2Form && (
                <>
                  <Field label="Item Subtitle">
                    <input
                      value={itemSubtitle}
                      onChange={(e) => setItemSubtitle(e.target.value)}
                      placeholder="Enter subtitle"
                      className={fieldClass}
                    />
                  </Field>
                  <Field label="Revision">
                    <input
                      value={revision}
                      onChange={(e) => setRevision(e.target.value)}
                      placeholder="e.g. Rev A"
                      className={fieldClass}
                    />
                  </Field>
                  <Field label="Item Type">
                    <select
                      value={itemType}
                      onChange={(e) => setItemType(e.target.value)}
                      className={selectClass}
                    >
                      {typeOptions.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Location">
                    <input
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="Storage location"
                      className={fieldClass}
                    />
                  </Field>
                </>
              )}
              {inventoryMode && !v2Inventory ? (
                <Field label="Category *">
                  <select
                    required
                    value={inventoryCategory}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    className={selectClass}
                  >
                    <option value="">Select inventory category</option>
                    {INVENTORY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </Field>
              ) : !inventoryMode && !makeItemsV2Form ? (
                <Field label="Location">
                  <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Storage location" className={fieldClass} />
                </Field>
              ) : null}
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
                      className={selectClass}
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
                        className={fieldClass}
                      />
                    </Field>
                  )}
                  <Field label="Reorder? *">
                    <select
                      required
                      value={consumablesReorderable}
                      onChange={(e) => setConsumablesReorderable(e.target.value)}
                      className={selectClass}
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
                  <Field label="Tool ID">
                    <input
                      value={toolId}
                      onChange={(e) => setToolId(e.target.value)}
                      readOnly={toolingIdentityLocked}
                      placeholder="Enter tool ID"
                      className={toolingIdentityLocked ? inv2LockedFieldClass : fieldClass}
                    />
                  </Field>
                  <Field label="Sub-type *">
                    <select
                      required
                      value={toolingSubtype}
                      disabled={toolingIdentityLocked}
                      onChange={(e) => {
                        setToolingSubtype(e.target.value);
                        if (e.target.value !== "Other") setToolingSubtypeOther("");
                      }}
                      className={toolingIdentityLocked ? inv2LockedSelectClass : selectClass}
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
                        readOnly={toolingIdentityLocked}
                        placeholder="Enter sub-type"
                        className={toolingIdentityLocked ? inv2LockedFieldClass : fieldClass}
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
                        placeholder={v2ToolingFlow ? "e.g. 25" : "0"}
                        className={`${fieldClass} pr-10${sizeAlreadyExists && addSizeUi ? " border-amber-400 focus:border-amber-500" : ""}`}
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
                        placeholder={v2ToolingFlow ? "e.g. 100" : "0"}
                        className={`${fieldClass} pr-10${sizeAlreadyExists && addSizeUi ? " border-amber-400 focus:border-amber-500" : ""}`}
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
                      placeholder={v2ToolingFlow ? "e.g. 5" : "0"}
                      className={`${fieldClass}${sizeAlreadyExists && addSizeUi ? " border-amber-400 focus:border-amber-500" : ""}`}
                    />
                  </Field>
                  {addSizeUi && sizeAlreadyExists && (
                    <p className="sm:col-span-2 text-[11px] font-medium text-amber-800">
                      This size already exists for this tooling group.
                    </p>
                  )}
                  {v2ToolingFlow && groupCheck?.exists && !addSizeUi && (
                    <p className="sm:col-span-2 text-[11px] font-medium text-amber-800">
                      This tooling group already exists — add a size (length, diameter, and radius are optional).
                    </p>
                  )}
                  <Field label="Reusable *">
                    <select
                      required
                      value={toolingRegrindable}
                      disabled={toolingIdentityLocked}
                      onChange={(e) => setToolingRegrindable(e.target.value)}
                      className={toolingIdentityLocked ? inv2LockedSelectClass : selectClass}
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
                  {addSizeUi ? (
                    <>
                      <Field label="Material Form *">
                        <select
                          value={materialForm}
                          disabled
                          className={inv2LockedSelectClass}
                        >
                          <option value={materialForm}>{rawMaterialFormOptionLabel(materialForm, inventoryV2)}</option>
                        </select>
                      </Field>
                      <Field label="Material Grade *">
                        <input
                          type="text"
                          readOnly
                          value={materialGrade}
                          className={inv2LockedFieldClass}
                        />
                      </Field>
                      {materialForm === "Hex" && (
                        <Field label="Section Profile (A/F) *">
                          <div className="relative">
                            <input
                              type="text"
                              readOnly
                              value={effectiveRawFields.sectionProfile || sectionProfile}
                              className={`${inv2LockedFieldClass} pr-10`}
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                        </Field>
                      )}
                    </>
                  ) : (
                    <Field label="Material Form *">
                      <select
                        required
                        value={materialForm}
                        onChange={(e) => handleMaterialFormChange(e.target.value)}
                        className={selectClass}
                      >
                        <option value="">Select material form</option>
                        {RAW_MATERIAL_FORMS.map((f) => (
                          <option key={f} value={f}>
                            {rawMaterialFormOptionLabel(f, inventoryV2)}
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}
                  {!addSizeUi &&
                  (materialForm === "Round Bar" || materialForm === "Hollow Bar" || materialForm === "Sheet" || materialForm === "Block" || materialForm === "Hex") ? (
                    <Field label={gradeRequired ? "Material Grade *" : "Material Grade"}>
                      <input
                        type="text"
                        required={gradeRequired}
                        placeholder="Grade only, e.g. TEST-EN8 or EN8"
                        value={materialGrade}
                        onChange={(e) => setMaterialGrade(e.target.value)}
                        className={fieldClass}
                      />
                      {v2GroupFlow &&
                        groupCheck?.exists &&
                        groupCheck.locked?.material_form === materialForm && (
                        <p className="text-[11px] font-medium text-amber-800 mt-0.5">
                          {rawMaterialGroupExistsHint(materialForm)}
                        </p>
                      )}
                    </Field>
                  ) : null}
                  {materialForm === "Round Bar" && (
                    <>
                      {(!addSizeMode || materialForm === "Round Bar") && (
                      <Field label={v2GroupFlow || addSizeUi ? "Outer Diameter *" : "Outer Diameter"}>
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder={v2GroupFlow ? "e.g. 25" : "0"}
                            required={v2GroupFlow || addSizeUi}
                            value={outerDiameter}
                            onChange={(e) => {
                              setOuterDiameter(e.target.value);
                              setSizeAlreadyExists(false);
                            }}
                            className={`${fieldClass} pr-10${sizeAlreadyExists && addSizeUi ? " border-amber-400 focus:border-amber-500" : ""}`}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                        </div>
                      </Field>
                      )}
                      <Field label={v2GroupFlow || addSizeUi ? "Stock Length *" : "Stock Length"}>
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder={v2GroupFlow ? "e.g. 3000" : "0"}
                            required={v2GroupFlow || addSizeUi}
                            value={stockLength}
                            onChange={(e) => {
                              setStockLength(e.target.value);
                              setSizeAlreadyExists(false);
                            }}
                            className={`${fieldClass} pr-10${sizeAlreadyExists && addSizeUi ? " border-amber-400 focus:border-amber-500" : ""}`}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                        </div>
                      {addSizeUi && sizeAlreadyExists && (
                        <p className="text-[11px] font-medium text-amber-800 mt-0.5">
                          A size with this outer diameter and stock length already exists for this material.
                        </p>
                      )}
                      </Field>
                    </>
                  )}
                  {materialForm === "Hollow Bar" && (() => {
                    const hollowDimsLocked =
                      !addSizeUi && v2GroupFlow && Boolean(groupCheck?.exists);
                    return (
                      <>
                        <Field label={v2GroupFlow || addSizeUi ? "Outer Diameter *" : "Outer Diameter"}>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder={v2GroupFlow ? "e.g. 25" : "0"}
                              required={v2GroupFlow || addSizeUi}
                              readOnly={hollowDimsLocked}
                              value={outerDiameter}
                              onChange={(e) => {
                                setOuterDiameter(e.target.value);
                                setSizeAlreadyExists(false);
                              }}
                              className={`${hollowDimsLocked ? inv2LockedFieldClass : fieldClass} pr-10${sizeAlreadyExists && addSizeUi ? " border-amber-400 focus:border-amber-500" : ""}`}
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                        </Field>
                        <Field label={v2GroupFlow || addSizeUi ? "Inner Diameter *" : "Inner Diameter"}>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder={v2GroupFlow ? "e.g. 20" : "0"}
                              required={v2GroupFlow || addSizeUi}
                              readOnly={hollowDimsLocked}
                              value={innerDiameter}
                              onChange={(e) => {
                                setInnerDiameter(e.target.value);
                                setSizeAlreadyExists(false);
                              }}
                              className={`${hollowDimsLocked ? inv2LockedFieldClass : fieldClass} pr-10${sizeAlreadyExists && addSizeUi ? " border-amber-400 focus:border-amber-500" : ""}`}
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                        </Field>
                        <Field label={v2GroupFlow || addSizeUi ? "Stock Length *" : "Stock Length"}>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder={v2GroupFlow ? "e.g. 3000" : "0"}
                              required={v2GroupFlow || addSizeUi}
                              value={stockLength}
                              onChange={(e) => {
                                setStockLength(e.target.value);
                                setSizeAlreadyExists(false);
                              }}
                              className={`${fieldClass} pr-10${sizeAlreadyExists && addSizeUi ? " border-amber-400 focus:border-amber-500" : ""}`}
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                          {v2GroupFlow && groupCheck?.exists && !addSizeUi && (
                            <p className="text-[11px] font-medium text-amber-800 mt-0.5">
                              This hollow bar group already exists — enter OD, ID, and stock length to add a size.
                            </p>
                          )}
                          {addSizeUi && sizeAlreadyExists && (
                            <p className="text-[11px] font-medium text-amber-800 mt-0.5">
                              A size with these OD, ID, and stock length values already exists.
                            </p>
                          )}
                        </Field>
                      </>
                    );
                  })()}
                  {materialForm === "Sheet" && (() => {
                    const sheetThicknessLocked =
                      !addSizeUi && v2GroupFlow && Boolean(groupCheck?.exists);
                    return (
                      <>
                        <Field label={v2GroupFlow || addSizeUi ? "Thickness *" : "Thickness"}>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder={v2GroupFlow ? "e.g. 3" : "0"}
                              required={v2GroupFlow || addSizeUi}
                              readOnly={sheetThicknessLocked}
                              value={thickness}
                              onChange={(e) => {
                                setThickness(e.target.value);
                                setSizeAlreadyExists(false);
                              }}
                              className={`${sheetThicknessLocked ? inv2LockedFieldClass : fieldClass} pr-10`}
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                        </Field>
                        <Field label={v2GroupFlow || addSizeUi ? "Width *" : "Width"}>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder={v2GroupFlow ? "e.g. 1000" : "0"}
                              required={v2GroupFlow || addSizeUi}
                              value={width}
                              onChange={(e) => {
                                setWidth(e.target.value);
                                setSizeAlreadyExists(false);
                              }}
                              className={`${fieldClass} pr-10${sizeAlreadyExists && addSizeUi ? " border-amber-400 focus:border-amber-500" : ""}`}
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                        </Field>
                        <Field label={v2GroupFlow || addSizeUi ? "Length *" : "Length"}>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder={v2GroupFlow ? "e.g. 2000" : "0"}
                              required={v2GroupFlow || addSizeUi}
                              value={length}
                              onChange={(e) => {
                                setLength(e.target.value);
                                setSizeAlreadyExists(false);
                              }}
                              className={`${fieldClass} pr-10${sizeAlreadyExists && addSizeUi ? " border-amber-400 focus:border-amber-500" : ""}`}
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                          {v2GroupFlow && groupCheck?.exists && !addSizeUi && (
                            <p className="text-[11px] font-medium text-amber-800 mt-0.5">
                              This sheet group already exists — enter width and length to add a size.
                            </p>
                          )}
                          {addSizeUi && sizeAlreadyExists && (
                            <p className="text-[11px] font-medium text-amber-800 mt-0.5">
                              A size with this width and length already exists for this sheet.
                            </p>
                          )}
                        </Field>
                      </>
                    );
                  })()}
                  {materialForm === "Block" && (
                    <>
                      <Field label={v2GroupFlow || addSizeUi ? "Length *" : "Length"}>
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder={v2GroupFlow ? "e.g. 200" : "0"}
                            required={v2GroupFlow || addSizeUi}
                            value={length}
                            onChange={(e) => {
                              setLength(e.target.value);
                              setSizeAlreadyExists(false);
                            }}
                            className={`${fieldClass} pr-10${sizeAlreadyExists && addSizeUi ? " border-amber-400 focus:border-amber-500" : ""}`}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                        </div>
                      </Field>
                      <Field label={v2GroupFlow || addSizeUi ? "Width *" : "Width"}>
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder={v2GroupFlow ? "e.g. 100" : "0"}
                            required={v2GroupFlow || addSizeUi}
                            value={width}
                            onChange={(e) => {
                              setWidth(e.target.value);
                              setSizeAlreadyExists(false);
                            }}
                            className={`${fieldClass} pr-10${sizeAlreadyExists && addSizeUi ? " border-amber-400 focus:border-amber-500" : ""}`}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                        </div>
                      </Field>
                      <Field label={v2GroupFlow || addSizeUi ? "Height *" : "Height"}>
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder={v2GroupFlow ? "e.g. 50" : "0"}
                            required={v2GroupFlow || addSizeUi}
                            value={height}
                            onChange={(e) => {
                              setHeight(e.target.value);
                              setSizeAlreadyExists(false);
                            }}
                            className={`${fieldClass} pr-10${sizeAlreadyExists && addSizeUi ? " border-amber-400 focus:border-amber-500" : ""}`}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                        </div>
                        {v2GroupFlow && groupCheck?.exists && !addSizeUi && (
                          <p className="text-[11px] font-medium text-amber-800 mt-0.5">
                            This billet group already exists — enter length, width, and height to add a size.
                          </p>
                        )}
                        {addSizeUi && sizeAlreadyExists && (
                          <p className="text-[11px] font-medium text-amber-800 mt-0.5">
                            A billet with these length, width, and height dimensions already exists.
                          </p>
                        )}
                      </Field>
                    </>
                  )}
                  {materialForm === "Hex" && (() => {
                    const hexProfileLocked =
                      !addSizeUi && v2GroupFlow && Boolean(groupCheck?.exists);
                    const profileValue = sectionProfile;
                    return (
                      <>
                        <Field label={v2GroupFlow || addSizeUi ? "Section Profile (A/F) *" : "Section Profile (A/F)"}>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder={v2GroupFlow ? "e.g. 19" : "0"}
                              required={v2GroupFlow || addSizeUi}
                              readOnly={hexProfileLocked}
                              value={profileValue}
                              onChange={(e) => {
                                setSectionProfile(e.target.value);
                                setSizeAlreadyExists(false);
                              }}
                              className={`${hexProfileLocked ? inv2LockedFieldClass : fieldClass} pr-10`}
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                        </Field>
                        <Field label={v2GroupFlow || addSizeUi ? "Stock Length *" : "Stock Length"}>
                          <div className="relative">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder={v2GroupFlow ? "e.g. 3000" : "0"}
                              required={v2GroupFlow || addSizeUi}
                              value={stockLength}
                              onChange={(e) => {
                                setStockLength(e.target.value);
                                setSizeAlreadyExists(false);
                              }}
                              className={`${fieldClass} pr-10${sizeAlreadyExists && addSizeUi ? " border-amber-400 focus:border-amber-500" : ""}`}
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-medium">mm</span>
                          </div>
                          {v2GroupFlow && groupCheck?.exists && !addSizeUi && (
                            <p className="text-[11px] font-medium text-amber-800 mt-0.5">
                              This hex group already exists — enter a stock length to add a size.
                            </p>
                          )}
                          {addSizeUi && sizeAlreadyExists && (
                            <p className="text-[11px] font-medium text-amber-800 mt-0.5">
                              A size with this stock length already exists for this hex.
                            </p>
                          )}
                        </Field>
                      </>
                    );
                  })()}
                </>
              )}
              {makeItemsV2Form ? (
                <>
                  <Field label="Unit of Measure">
                    <select
                      value={unitOfMeasure}
                      onChange={(e) => setUnitOfMeasure(e.target.value)}
                      className={selectClass}
                    >
                      {unitOptions.map((u) => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Status">
                    <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectClass}>
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="On-Hand Quantity">
                    <input
                      type="number"
                      min={0}
                      value={onHand}
                      onChange={(e) => setOnHand(e.target.value)}
                      className={fieldClass}
                    />
                    <p className="text-[10px] text-gray-500 mt-0.5">Initial stock quantity</p>
                  </Field>
                  <Field label="Minimum Stock Level">
                    <input
                      type="number"
                      min={0}
                      value={minStock}
                      onChange={(e) => setMinStock(e.target.value)}
                      className={fieldClass}
                    />
                    <p className="text-[10px] text-gray-500 mt-0.5">Safety stock level</p>
                  </Field>
                  <Field label="Lead Time (Days)">
                    <input
                      type="number"
                      min={0}
                      value={leadTime}
                      onChange={(e) => setLeadTime(e.target.value)}
                      placeholder="Days"
                      className={fieldClass}
                    />
                  </Field>
                </>
              ) : (
                <>
              {!v2Inventory && (
                <Field label="Unit of Measure">
                  <select value={unitOfMeasure} onChange={(e) => setUnitOfMeasure(e.target.value)} className={selectClass}>
                    {unitOptions.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </Field>
              )}
              {v2Inventory && (
                <Field label="Revision">
                  <input value={revision} onChange={(e) => setRevision(e.target.value)} placeholder="Revision" className={fieldClass} />
                </Field>
              )}
              {v2Inventory && isHexMaterial ? (
                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="Status">
                    <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectClass}>
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Location">
                    <input
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="Storage location"
                      className={fieldClass}
                    />
                  </Field>
                </div>
              ) : (
                <Field label="Status">
                  <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectClass}>
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </Field>
              )}
              {v2ModalUi ? (
                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="On-Hand Quantity">
                    <input
                      type="number"
                      min={0}
                      value={onHand}
                      onChange={(e) => setOnHand(e.target.value)}
                      className={fieldClass}
                    />
                    <p className="text-[10px] text-gray-500 mt-0.5">Initial stock quantity</p>
                  </Field>
                  <Field label="Unit of Measure">
                    <select
                      value={unitOfMeasure}
                      onChange={(e) => setUnitOfMeasure(e.target.value)}
                      className={selectClass}
                    >
                      {unitOptions.map((u) => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                    </select>
                  </Field>
                </div>
              ) : (
                <Field label="On-Hand Quantity">
                  <input type="number" min={0} value={onHand} onChange={(e) => setOnHand(e.target.value)} className={fieldClass} />
                  <p className="text-[10px] text-gray-500 mt-0.5">Initial stock quantity</p>
                </Field>
              )}
                </>
              )}
              {v2Inventory && inventoryMode ? (
                <div
                  className={`sm:col-span-2 grid grid-cols-1 gap-3 ${
                    isHexMaterial ? "sm:grid-cols-2" : "sm:grid-cols-3"
                  }`}
                >
                  <Field label={isConsumables ? "Minimum Stock Level *" : "Minimum Stock Level"}>
                    <input
                      type="number"
                      min={isConsumables ? 1 : 0}
                      required={isConsumables}
                      value={minStock}
                      onChange={(e) => setMinStock(e.target.value)}
                      className={fieldClass}
                    />
                    <p className="text-[10px] text-gray-500 mt-0.5">
                      {isConsumables
                        ? "Reorder point — alert when available stock falls below this"
                        : "Safety stock level"}
                    </p>
                  </Field>
                  <Field label="Lead Time (Days)">
                    <input
                      type="number"
                      min={0}
                      value={leadTime}
                      onChange={(e) => setLeadTime(e.target.value)}
                      placeholder="Days"
                      className={fieldClass}
                    />
                  </Field>
                  {!isHexMaterial && (
                    <Field label="Location">
                      <input
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="Storage location"
                        className={fieldClass}
                      />
                    </Field>
                  )}
                </div>
              ) : makeItemsV2Form ? null : (
                <>
                  <Field label={isConsumables ? "Minimum Stock Level *" : "Minimum Stock Level"}>
                    <input
                      type="number"
                      min={isConsumables ? 1 : 0}
                      required={isConsumables}
                      value={minStock}
                      onChange={(e) => setMinStock(e.target.value)}
                      className={fieldClass}
                    />
                    <p className="text-[10px] text-gray-500 mt-0.5">
                      {isConsumables
                        ? "Reorder point — alert when available stock falls below this"
                        : "Safety stock level"}
                    </p>
                  </Field>
                  <Field label="Lead Time (Days)">
                    <input
                      type="number"
                      min={0}
                      value={leadTime}
                      onChange={(e) => setLeadTime(e.target.value)}
                      placeholder="Days"
                      className={fieldClass}
                    />
                  </Field>
                  {inventoryMode && (
                    <Field label="Location">
                      <input
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="Storage location"
                        className={fieldClass}
                      />
                    </Field>
                  )}
                </>
              )}
            </div>

            <div
              className={
                v2ModalUi
                  ? "grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-[#E4E4E4] items-stretch"
                  : "space-y-4 pt-2 border-t border-gray-100"
              }
            >
            {/* Drag & Drop Attachments Section */}
            <div className={`min-w-0 ${v2ModalUi ? "flex flex-col h-full gap-2" : "space-y-2"}`}>
              <div className="flex items-center justify-between gap-2 shrink-0">
                <label className="text-[12px] font-bold text-[#1F192F]">
                  {inventoryMode ? "Inventory Attachments" : "Item Attachments"}
                </label>
                <span className="text-[11px] text-gray-500 font-medium shrink-0">
                  {addSizeUi
                    ? `${parentMediaFiles.length} file${parentMediaFiles.length === 1 ? "" : "s"} from group`
                    : `${files.length} file${files.length === 1 ? "" : "s"} attached`}
                </span>
              </div>

              {addSizeUi ? (
                parentMediaFiles.length > 0 ? (
                  <div
                    className={`space-y-1.5 pr-1 min-h-0 ${
                      v2ModalUi ? "mt-1 max-h-52 overflow-y-auto flex-1" : "mt-2 max-h-48 overflow-y-auto"
                    }`}
                  >
                    {parentMediaFiles.map((file, idx) => {
                      const coverNorm = normalizeUploadPath(itemImage);
                      const pathNorm = normalizeUploadPath(file.path);
                      const isCover = Boolean(coverNorm && pathNorm && coverNorm === pathNorm);
                      return (
                        <div
                          key={`${file.path}-${idx}`}
                          className={`flex items-center justify-between gap-3 p-2 rounded-lg border ${
                            isCover ? "border-[#A00000] bg-[#FFF8F8]" : "border-gray-200 bg-white"
                          }`}
                        >
                          <AttachmentPreview
                            path={file.path}
                            name={file.name}
                            showHoverPreview
                            popupZoom
                            thumbnailClassName="h-10 w-10"
                            className="min-w-0 flex-1"
                          />
                          {isCover && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold shrink-0">
                              <Star className="w-3 h-3 fill-amber-500 text-amber-600" />
                              Cover
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div
                    className={`rounded-[12px] border border-dashed border-gray-200 bg-gray-50/50 text-center text-xs text-gray-500 ${
                      v2ModalUi ? "p-6 flex-1 min-h-[168px] flex items-center justify-center" : "p-4"
                    }`}
                  >
                    No files on the material group yet. Add them on the group detail page.
                  </div>
                )
              ) : (
                <>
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
                className={`cursor-pointer border-2 border-dashed text-center transition-all ${
                  v2ModalUi
                    ? `rounded-[12px] flex flex-col justify-center shrink-0 ${
                        files.length > 0 ? "p-4 min-h-[120px]" : "p-6 flex-1 min-h-[168px]"
                      }`
                    : "rounded-xl p-4"
                } ${isDragging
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
                  <div
                    className={`flex items-center justify-center rounded-full text-[#A00000] ${
                      v2ModalUi ? "w-10 h-10 bg-[#F4D5D5]" : "w-9 h-9 bg-red-50"
                    }`}
                  >
                    <UploadCloud className={v2ModalUi ? "w-[22px] h-[22px]" : "w-5 h-5"} strokeWidth={2} />
                  </div>
                  <p className="text-xs font-semibold text-gray-700">
                    {v2ModalUi ? (
                      <>
                        Drag &amp; drop files here or <span className="text-[#A00000] font-bold">browse</span>
                      </>
                    ) : (
                      <>
                        Drag & drop files here, or <span className="text-[#A00000] underline font-bold">browse</span>
                      </>
                    )}
                  </p>
                  <p className="text-[10px] text-gray-400">
                    Supports images, PDF, CAD (STEP/STP), DOC, etc. Choose which image to use as cover below.
                  </p>
                </div>
              </div>

              {/* Attached Files List & Cover Selector */}
              {files.length > 0 && (
                <div
                  className={`space-y-1.5 pr-1 min-h-0 ${
                    v2ModalUi ? "mt-1 max-h-40 overflow-y-auto" : "mt-2 max-h-48 overflow-y-auto"
                  }`}
                >
                  {files.map((file, idx) => {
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
                          <CreateModalPendingFilePreview
                            previewUrl={getPendingFilePreviewUrl(file)}
                            fileName={file.name}
                            thumbnailClassName={v2ModalUi ? "h-10 w-10" : "h-8 w-8"}
                            showHoverPreview={v2ModalUi || inventoryMode}
                          />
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
                </>
              )}
            </div>

            {v2ModalUi ? (
              <div className="flex flex-col min-h-0 h-full gap-1 self-stretch">
                <label className="text-[12px] font-bold text-[#1F192F] shrink-0">Description</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={inventoryMode ? "Inventory description" : "Item description"}
                  className={`${fieldClass} resize-none flex-1 min-h-[168px] w-full`}
                />
              </div>
            ) : (
              <Field label="Description">
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={inventoryMode ? "Inventory description" : "Item description"}
                  className={`${fieldClass} resize-none`}
                />
              </Field>
            )}
            </div>

            {isBuyType && !addSizeMode && (
              <div
                className={`grid grid-cols-1 gap-3 pt-2 border-t ${
                  v2ModalUi ? "border-[#E4E4E4] sm:grid-cols-3" : "border-gray-100 sm:grid-cols-2"
                }`}
              >
                <div className={v2ModalUi ? "sm:col-span-3" : "sm:col-span-2"}>
                  <p className={`font-bold ${v2ModalUi ? "text-sm text-[#A00000]" : "text-sm text-gray-800"}`}>
                    Supplier Details
                  </p>
                </div>
                <div className={`relative min-w-0 ${v2ModalUi ? "" : "sm:col-span-2"}`} ref={vendorWrapRef}>
                  <Field label="Vendor Name">
                    <input
                      value={vendorName}
                      onChange={(e) => {
                        setVendorName(e.target.value);
                        setVendorId(null);
                        searchVendors(e.target.value);
                      }}
                      onFocus={() => vendorName.trim() && searchVendors(vendorName)}
                      placeholder="Search vendor"
                      className={fieldClass}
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
                            setSpeciality(v.speciality || v.tags || "");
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
                    className={fieldClass}
                  />
                </Field>
                {v2Inventory && (
                  <Field label="Tag">
                    <input
                      value={speciality}
                      onChange={(e) => setSpeciality(e.target.value)}
                      placeholder="Select tag"
                      className={fieldClass}
                    />
                  </Field>
                )}
              </div>
            )}

          </div>

          <div className="flex justify-end gap-3 px-5 py-4 border-t border-gray-100 shrink-0 bg-white rounded-b-2xl">
            <button
              type="button"
              onClick={onClose}
              className={v2ModalUi ? inv2GhostButtonClass : "px-4 py-2 rounded-full text-sm font-medium text-gray-600 border border-gray-200 hover:bg-gray-50"}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                saving ||
                (!v2GroupOrToolingFlow && nameAlreadyExists) ||
                (v2GroupOrToolingFlow && sizeAlreadyExists)
              }
              className={
                v2ModalUi
                  ? `${inv2PrimaryButtonClass} disabled:opacity-50`
                  : "px-5 py-2 rounded-full text-sm font-semibold text-white bg-[#A00000] hover:bg-[#8A0000] disabled:opacity-50"
              }
            >
              {saving ? "Saving…" : addSizeUi ? "Add size" : inventoryMode ? "Save Inventory" : "Save Item"}
            </button>
          </div>
        </form>
      </div>

      {groupDialogOpen && groupCheck?.exists && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-5 space-y-3">
            <h3 className="text-base font-semibold text-gray-900">
              {v2ToolingFlow ? "Tooling group already exists" : "Material group already exists"}
            </h3>
            <p className="text-sm text-gray-600">
              <span className="font-medium">
                {v2ToolingFlow ? groupCheck.displayName || toolId : groupParentLabel}
              </span>{" "}
              already exists with {groupCheck.sizes?.length ?? 0} size
              {(groupCheck.sizes?.length ?? 0) === 1 ? "" : "s"}. Add a new size under it?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                className="px-4 py-2 text-sm rounded-full border border-gray-200 text-gray-700"
                onClick={() => setGroupDialogOpen(false)}
              >
                No
              </button>
              <button
                type="button"
                className="px-4 py-2 text-sm rounded-full bg-[#A00000] text-white font-semibold"
                disabled={saving}
                onClick={() => (v2ToolingFlow ? submitV2Tooling(true) : submitV2RawMaterial(true))}
              >
                Yes, add size
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const CreateModalPendingFilePreview: React.FC<{
  previewUrl: string;
  fileName: string;
  thumbnailClassName?: string;
  showHoverPreview?: boolean;
}> = ({ previewUrl, fileName, thumbnailClassName = "h-8 w-8", showHoverPreview = true }) => (
  <AttachmentPreview
    path={previewUrl}
    name={fileName}
    showName={false}
    thumbnailClassName={thumbnailClassName}
    compact
    showHoverPreview={showHoverPreview}
    popupZoom={showHoverPreview}
    interactive
    className="shrink-0"
  />
);

const Field: React.FC<{ label: string; children: React.ReactNode; inv2?: boolean }> = ({
  label,
  children,
  inv2 = false,
}) => {
  const required = /\s*\*$/.test(label);
  const text = required ? label.replace(/\s*\*$/, "") : label;
  return (
    <div className="flex flex-col gap-1">
      <label className={`text-[12px] font-bold ${inv2 ? "text-[#1F192F]" : "text-gray-800"}`}>
        {text}
        {required ? <span className={inv2 ? "text-[#A00000]" : "text-red-500"}> *</span> : null}
      </label>
      {children}
    </div>
  );
};
