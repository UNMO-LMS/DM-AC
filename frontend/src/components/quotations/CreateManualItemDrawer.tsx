import { AppSelect } from "../ui/app-combobox";
import React, { useEffect, useRef, useState } from "react";
import { Paperclip, X, Loader2 } from "lucide-react";
import { AnimatedTrash } from "../ui/animated-icons/AnimatedTrash";
import toast from "react-hot-toast";
import { api } from "../../lib/api";
import type { QuotationLineItem } from "../../types/quotation.types";
import { documentAlreadyAttached, type LineDocumentFile } from "../../lib/lineDocuments";

export type DrawerItemMode = "catalog" | "item" | "manual" | "subcontract" | "temporary";

interface Props {
  open: boolean;
  mode?: DrawerItemMode;
  onClose: () => void;
  quotationStatus?: string;
  onAddItem: (item: QuotationLineItem) => void;
}

export const CreateManualItemDrawer: React.FC<Props> = ({
  open,
  mode = "manual",
  onClose,
  quotationStatus = "Draft",
  onAddItem,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Form State
  const [itemNumber, setItemNumber] = useState("");
  const [itemDescription, setItemDescription] = useState("");
  const [markupPct, setMarkupPct] = useState("0.00%");
  const [quantity, setQuantity] = useState("1");
  const [initialRevision, setInitialRevision] = useState("");
  const [itemOrigin, setItemOrigin] = useState("Make");
  const [unitType, setUnitType] = useState("");
  const [unitOfMeasure, setUnitOfMeasure] = useState("");

  // Toggles
  const [isDraft, setIsDraft] = useState(false);
  const [singleUseItem, setSingleUseItem] = useState(false);
  const [lotTracked, setLotTracked] = useState(true);

  // Attachments
  const [attachedFiles, setAttachedFiles] = useState<LineDocumentFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      if (mode === "subcontract") {
        setItemOrigin("Subcontract");
      } else {
        setItemOrigin("Make");
      }
    }
  }, [open, mode]);

  if (!open) return null;

  const headerTitle =
    mode === "item"
      ? "Create New Item"
      : mode === "subcontract"
        ? "Create Subcontract"
        : "Create Manual Item";

  const resetForm = () => {
    setItemNumber("");
    setItemDescription("");
    setMarkupPct("0.00%");
    setQuantity("1");
    setInitialRevision("");
    setItemOrigin("Make");
    setUnitType("");
    setUnitOfMeasure("");
    setIsDraft(false);
    setSingleUseItem(false);
    setLotTracked(true);
    setAttachedFiles([]);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleFileUpload = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (!files.length) return;

    for (const file of files) {
      if (documentAlreadyAttached(attachedFiles, file.name)) {
        toast.error(`"${file.name}" is already attached.`);
        continue;
      }

      setUploading(true);
      try {
        const form = new FormData();
        form.append("entityType", "Quotation");
        form.append("file", file);

        const res = await api.post("/api/uploads", form, {
          headers: { "Content-Type": "multipart/form-data" },
        });

        const path = res.data?.filePath || res.data?.path;
        if (!path) throw new Error("Upload failed");

        setAttachedFiles((prev) => [...prev, { name: file.name, path }]);
        toast.success(`Attached "${file.name}"`);
      } catch (err: any) {
        toast.error(err?.response?.data?.message || `Failed to upload "${file.name}".`);
      } finally {
        setUploading(false);
      }
    }
  };

  const handleRemoveFile = (index: number) => {
    setAttachedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleMarkupChange = (val: string) => {
    const clean = val.replace(/%/g, "").trim();
    if (clean === "" || /^\d*\.?\d*$/.test(clean)) {
      setMarkupPct(clean ? `${clean}%` : "");
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    const title = itemNumber.trim();
    if (!title) {
      toast.error("Item Number is required.");
      return;
    }

    const qty = Math.max(1, parseInt(quantity, 10) || 1);
    const parsedMarkup = parseFloat(markupPct.replace(/%/g, "")) || 0;

    if (attachedFiles.length === 0 && mode === "manual") {
      toast.error(
        "File attachment is required for manual items. Please attach a supporting document."
      );
      return;
    }

    setSaving(true);
    try {
      const isSubcon = mode === "subcontract" || itemOrigin.toLowerCase() === "subcontract";
      const newLine: QuotationLineItem = {
        key: Math.random().toString(36).slice(2, 10),
        item_title: title,
        item_subtitle: itemDescription.trim(),
        itemId: null,
        quantity: qty,
        price: 0,
        total: 0,
        pricingMode: isSubcon ? "subcon" : mode === "item" ? "calculator" : "manual",
        is_subcontracted: isSubcon,
        vendor_id: null,
        markup_pct: parsedMarkup > 0 ? parsedMarkup : null,
        documents: attachedFiles,
        subcontract_document: attachedFiles[0]?.path || null,
        notes: null,
        item_notes: null,
        isWon: quotationStatus.toLowerCase() === "partially won" ? false : true,
        lead_time: null,
        leadTime: null,
        temp_bom: null,
      };

      onAddItem(newLine);
      toast.success(`"${title}" added to quotation.`);
      handleClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to add item.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex justify-end bg-black/40 backdrop-blur-xs transition-opacity animate-in fade-in duration-200">
      <div
        className="w-full max-w-[540px] bg-white h-full shadow-2xl flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-300"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-drawer-title"
      >
        {/* Top Header */}
        <div className="bg-[#8B0000] px-6 py-4 flex items-center justify-between text-white shrink-0 shadow-sm">
          <h2 id="create-drawer-title" className="text-base font-semibold tracking-wide">
            {headerTitle}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-md hover:bg-white/20 text-white transition-colors"
            aria-label="Close panel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="flex-1 px-6 py-6 space-y-5 overflow-y-auto">
          {/* Item Number */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-gray-700">
              Item Number <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              value={itemNumber}
              onChange={(e) => setItemNumber(e.target.value)}
              placeholder="Enter item number or title"
              className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#8B0000] focus:border-[#8B0000] transition-colors"
            />
          </div>

          {/* Item Description */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-gray-700">
              Item Description
            </label>
            <textarea
              rows={3}
              value={itemDescription}
              onChange={(e) => setItemDescription(e.target.value)}
              placeholder="Enter item description"
              className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#8B0000] focus:border-[#8B0000] transition-colors resize-none"
            />
          </div>

          {/* Row 1: Markup (%) | Quantity */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-gray-700">
                Markup (%)
              </label>
              <input
                type="text"
                value={markupPct}
                onChange={(e) => handleMarkupChange(e.target.value)}
                placeholder="0.00%"
                className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#8B0000] focus:border-[#8B0000] transition-colors"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-gray-700">
                Quantity
              </label>
              <input
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="1"
                className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#8B0000] focus:border-[#8B0000] transition-colors"
              />
            </div>
          </div>

          {/* Row 2: Initial Revision (Optional) | Item Origin */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-gray-700">
                Initial Revision (Optional)
              </label>
              <input
                type="text"
                value={initialRevision}
                onChange={(e) => setInitialRevision(e.target.value)}
                placeholder="e.g. A"
                className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#8B0000] focus:border-[#8B0000] transition-colors"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-gray-700">
                Item Origin
              </label>
              <AppSelect
                value={itemOrigin}
                onChange={(e) => setItemOrigin(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-[#8B0000] focus:border-[#8B0000] transition-colors cursor-pointer"
              >
                <option value="Make">Make</option>
                <option value="Buy">Buy</option>
                <option value="Subcontract">Subcontract</option>
              </AppSelect>
            </div>
          </div>

          {/* Row 3: Unit Type | Unit of Measure */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-gray-700">
                Unit Type
              </label>
              <input
                type="text"
                value={unitType}
                onChange={(e) => setUnitType(e.target.value)}
                placeholder="e.g. Component"
                className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#8B0000] focus:border-[#8B0000] transition-colors"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-gray-700">
                Unit of Measure
              </label>
              <input
                type="text"
                value={unitOfMeasure}
                onChange={(e) => setUnitOfMeasure(e.target.value)}
                placeholder="e.g. Each"
                className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#8B0000] focus:border-[#8B0000] transition-colors"
              />
            </div>
          </div>

          {/* Toggles Row */}
          <div className="flex items-center justify-between pt-2 pb-1 border-t border-gray-100">
            {/* Is Draft */}
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-medium text-gray-700">Is Draft</span>
              <button
                type="button"
                role="switch"
                aria-checked={isDraft}
                onClick={() => setIsDraft(!isDraft)}
                className={`relative w-10 h-5.5 rounded-full transition-colors shrink-0 ${isDraft ? "bg-[#8B0000]" : "bg-gray-200"
                  }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-4.5 h-4.5 bg-white rounded-full shadow-xs transition-transform ${isDraft ? "translate-x-4.5" : "translate-x-0"
                    }`}
                />
              </button>
            </div>

            {/* Single Use Item */}
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-medium text-gray-700">Single Use Item</span>
              <button
                type="button"
                role="switch"
                aria-checked={singleUseItem}
                onClick={() => setSingleUseItem(!singleUseItem)}
                className={`relative w-10 h-5.5 rounded-full transition-colors shrink-0 ${singleUseItem ? "bg-[#8B0000]" : "bg-gray-200"
                  }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-4.5 h-4.5 bg-white rounded-full shadow-xs transition-transform ${singleUseItem ? "translate-x-4.5" : "translate-x-0"
                    }`}
                />
              </button>
            </div>

            {/* Lot Tracked */}
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-medium text-gray-700">Lot Tracked</span>
              <button
                type="button"
                role="switch"
                aria-checked={lotTracked}
                onClick={() => setLotTracked(!lotTracked)}
                className={`relative w-10 h-5.5 rounded-full transition-colors shrink-0 ${lotTracked ? "bg-[#8B0000]" : "bg-gray-200"
                  }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-4.5 h-4.5 bg-white rounded-full shadow-xs transition-transform ${lotTracked ? "translate-x-4.5" : "translate-x-0"
                    }`}
                />
              </button>
            </div>
          </div>

          {/* Item Attachments */}
          <div className="space-y-2 pt-2 border-t border-gray-100">
            <label className="block text-xs font-semibold text-gray-800">
              Item Attachments
            </label>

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
                if (e.dataTransfer.files?.length) {
                  void handleFileUpload(e.dataTransfer.files);
                }
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border border-dashed rounded-lg p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${isDragging
                ? "border-[#8B0000] bg-red-50/50"
                : "border-gray-300 hover:border-gray-400 bg-white"
                }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleFileUpload(e.target.files);
                  }
                  e.target.value = "";
                }}
              />
              {uploading ? (
                <div className="flex items-center gap-2 text-sm text-gray-500 py-2">
                  <Loader2 className="w-5 h-5 animate-spin text-[#8B0000]" />
                  <span>Uploading files...</span>
                </div>
              ) : (
                <>
                  <div className="p-2 rounded-full bg-gray-50 text-gray-400 mb-2">
                    <Paperclip className="w-5 h-5" />
                  </div>
                  <p className="text-xs text-gray-500">
                    Drop files here or <span className="text-[#8B0000] font-medium">click to browse</span>
                  </p>
                </>
              )}
            </div>

            {/* Attached files list */}
            {attachedFiles.length > 0 && (
              <ul className="space-y-1.5 mt-2">
                {attachedFiles.map((f, idx) => (
                  <li
                    key={`${f.name}-${idx}`}
                    className="flex items-center justify-between px-3 py-1.5 text-xs bg-gray-50 rounded-md border border-gray-200"
                  >
                    <span className="truncate max-w-[320px] text-gray-700" title={f.name}>
                      {f.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveFile(idx)}
                      className="text-gray-400 hover:text-red-600 transition-colors"
                      title="Remove file"
                    >
                      <AnimatedTrash size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Drawer Bottom Actions */}
        <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-100 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => handleSubmit()}
            disabled={saving || uploading}
            className="px-5 py-2 text-xs font-semibold text-white bg-[#8B0000] rounded-md hover:bg-[#730000] transition-colors disabled:opacity-50 flex items-center gap-1.5 shadow-xs"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            <span>Add to Quotation</span>
          </button>
        </div>
      </div>
    </div>
  );
};
