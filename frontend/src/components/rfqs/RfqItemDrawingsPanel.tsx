import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, FilePlus, Package, Paperclip, Pencil, Plus, Search, X } from "lucide-react";
import { InspectorCloseButton } from "../quotations/InspectorCloseButton";
import { QuotationTextField } from "../quotations/design/QuotationTextField";
import toast from "react-hot-toast";
import { api } from "../../lib/api";
import { dropDuplicateFiles } from "../../lib/attachmentGuard";
import { itemService } from "../../api/itemService";
import { normalizeUploadPath } from "../../lib/itemDetailUtils";
import { useFileDropzone } from "../../hooks/useFileDropzone";
import type { CatalogItem } from "../../types/item.types";
import { AuthenticatedThumb } from "../shared/AuthenticatedThumb";
import { RfqDocumentPreview } from "./RfqDocumentPreview";
import { RfqDrawingEditor } from "./RfqDrawingEditor";
import { isDrawableFile, rfqItemFiles, type RfqItem, type RfqItemDrawing, type RfqShareFile } from "./rfqItemModel";

interface Props {
  rfqNumber: string;
  dueDate: string;
  onDueDateChange: (value: string) => void;
  internalNotes: string;
  onInternalNotesChange: (value: string) => void;
  items: RfqItem[];
  catalogItems: CatalogItem[];
  scope: "item" | "inventory";
  legacyFiles: RfqShareFile[];
  onChangeItem: (itemId: number, patch: Partial<RfqItem>) => void;
  onAddCatalogItem: (item: CatalogItem) => void;
  onUseLegacyFile: (itemId: number, file: RfqShareFile) => void;
  /** When true (embedded in 2-column RfqForm right rail), hides duplicate header, item list, and notes. */
  inspectorOnly?: boolean;
  selectedItemId?: number | null;
  onClose?: () => void;
}

const fieldClass =
  "w-full rounded-lg border border-transparent bg-[#F3F4F6] px-3 py-2.5 text-sm font-semibold text-[#C81E1E] outline-none focus:border-[#E11D48]/30 focus:ring-2 focus:ring-[#E11D48]/15";

export const RfqItemDrawingsPanel: React.FC<Props> = ({
  rfqNumber,
  dueDate,
  onDueDateChange,
  internalNotes,
  onInternalNotesChange,
  items,
  catalogItems,
  scope,
  legacyFiles,
  onChangeItem,
  onAddCatalogItem,
  onUseLegacyFile,
  inspectorOnly = false,
  selectedItemId = null,
  onClose,
}) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [addOpen, setAddOpen] = useState(false);
  const [addQuery, setAddQuery] = useState("");
  const [editing, setEditing] = useState(false);
  const [fileIndex, setFileIndex] = useState(0);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadingRef = useRef(false);

  useEffect(() => {
    setSelectedIndex((index) => Math.min(index, Math.max(0, items.length - 1)));
  }, [items.length]);

  useEffect(() => {
    if (selectedItemId == null) return;
    const idx = items.findIndex((it) => it.itemId === selectedItemId);
    if (idx >= 0) setSelectedIndex(idx);
  }, [selectedItemId, items]);

  const selected = items[selectedIndex] ?? null;
  const files = rfqItemFiles(selected);
  const activeFile = files[fileIndex] ?? files[0] ?? null;

  useEffect(() => {
    setFileIndex(0);
    setEditing(false);
  }, [selected?.itemId]);

  useEffect(() => {
    setFileIndex((index) => Math.min(index, Math.max(0, files.length - 1)));
  }, [files.length]);

  const catalogChoices = useMemo(() => {
    const selectedIds = new Set(items.map((item) => item.itemId));
    const query = addQuery.trim().toLowerCase();
    return catalogItems.filter((item) => {
      if (selectedIds.has(item.id)) return false;
      const make =
        item.item_type === "Make Sell" ||
        item.item_type === "Make Only" ||
        item.inventory_category === "Assemblies Component";
      if (scope === "item" ? !make : make) return false;
      if (!query) return true;
      return (
        (item.itemName || "").toLowerCase().includes(query) ||
        (item.itemId || "").toString().toLowerCase().includes(query) ||
        (item.description || "").toLowerCase().includes(query)
      );
    });
  }, [addQuery, catalogItems, items, scope]);

  const uploadDrawing = async (fileList: FileList | File[]) => {
    if (!selected || uploadingRef.current) return;
    const incoming = dropDuplicateFiles(Array.from(fileList), rfqItemFiles(selected));
    if (!incoming.length) return;
    uploadingRef.current = true;
    setUploading(true);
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
          if (!path) throw new Error("Upload failed.");
          const drawing: RfqItemDrawing = {
            name: file.name,
            path,
            annotatedPath: null,
            shapes: [],
            source: "upload",
          };
          return drawing;
        })
      );
      const attachments = [...rfqItemFiles(selected), ...uploaded];
      onChangeItem(selected.itemId, {
        attachments,
        drawing: selected.drawing?.path ? selected.drawing : uploaded[0],
      });
      setFileIndex(attachments.length - 1);
      try {
        await itemService.appendAttachments(
          selected.itemId,
          uploaded.map((file) => file.path)
        );
        toast.success(uploaded.length === 1 ? "File attached" : `${uploaded.length} files attached`);
      } catch (err: unknown) {
        const message =
          (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message ||
          (err as { message?: string })?.message ||
          "Could not add the file to the item.";
        toast.error(`Saved on this RFQ. ${message}`);
      }
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message ||
        (err as { message?: string })?.message ||
        "Upload failed.";
      toast.error(message);
    } finally {
      uploadingRef.current = false;
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const { dragOver, onDragEnter, onDragOver, onDragLeave, onDrop } = useFileDropzone((files) => {
    void uploadDrawing(files);
  });

  const drawing = activeFile;
  const canDraw = Boolean(drawing && isDrawableFile(drawing.path, drawing.name));
  const previewPath = drawing ? normalizeUploadPath((canDraw && drawing.annotatedPath) || drawing.path) : null;

  const removeActiveFile = () => {
    if (!selected || !drawing) return;
    const attachments = files.filter((file) => file.path !== drawing.path);
    const nextIndex = Math.min(fileIndex, Math.max(0, attachments.length - 1));
    setFileIndex(nextIndex);
    onChangeItem(selected.itemId, {
      attachments,
      drawing: attachments[nextIndex] ?? null,
    });
  };

  return (
    <div className="space-y-4">
      {!inspectorOnly && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white px-5 py-4 shadow-sm">
          <div className="min-w-0">
            <h2 className="text-xl font-bold text-gray-900">RFQ Details</h2>
            <p className="mt-0.5 text-sm text-gray-500">Review and manage RFQ items, drawings and specifications.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-gray-500">
              Due
              <input
                type="date"
                value={dueDate}
                onChange={(e) => onDueDateChange(e.target.value)}
                className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-800"
              />
            </label>
            <span className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-800">
              {rfqNumber || "RFQ"}
            </span>
          </div>
        </div>
      )}

      <div className={inspectorOnly ? "grid grid-cols-1" : "grid grid-cols-1 items-start gap-4 xl:grid-cols-[320px_minmax(0,1fr)] xl:items-stretch"}>
        {!inspectorOnly && (
        <div className="relative xl:min-h-0">
        <section className="flex max-h-[70vh] min-h-[420px] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white p-4 shadow-sm xl:absolute xl:inset-0 xl:max-h-none xl:min-h-0">
          <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
            <h3 className="text-base font-bold text-gray-900">Items ({items.length})</h3>
            <button
              type="button"
              onClick={() => {
                setAddQuery("");
                setAddOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FDECEC] px-3 py-1.5 text-sm font-semibold text-[#C81E1E] hover:bg-[#fbd5d5]"
            >
              <Plus className="h-4 w-4" />
              Add Item
            </button>
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
            {items.length === 0 && (
              <p className="rounded-xl border border-dashed border-gray-200 px-3 py-8 text-center text-sm text-gray-500">
                Add an item to attach its drawing.
              </p>
            )}
            {items.map((item, index) => {
              const active = index === selectedIndex;
              return (
                <button
                  key={item.itemId}
                  type="button"
                  onClick={() => setSelectedIndex(index)}
                  className={`flex w-full items-center gap-3 rounded-xl border bg-white p-3 text-left transition-colors ${
                    active ? "border-[#E11D48] shadow-[0_0_0_1px_#E11D48]" : "border-gray-200 hover:border-gray-300"
                  }`}
                >
                  <span className="flex h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-gray-50 text-[#E11D48]">
                    {item.itemImage ? (
                      <AuthenticatedThumb
                        url={normalizeUploadPath(item.itemImage) || item.itemImage}
                        alt={item.itemName}
                        className="h-full w-full object-cover"
                        fallback={<Package className="h-5 w-5" />}
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center">
                        <Package className="h-5 w-5" />
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-gray-900">Item {index + 1}</span>
                    <span className="block truncate text-xs text-gray-500">{item.itemName}</span>
                    <span className="mt-0.5 block text-[11px] text-gray-400">
                      Qty: {item.qty}
                      {item.unit ? ` · ${item.unit}` : ""}
                      {rfqItemFiles(item).length ? ` · ${rfqItemFiles(item).length} file${rfqItemFiles(item).length === 1 ? "" : "s"}` : ""}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-gray-300" />
                </button>
              );
            })}
          </div>
        </section>
        </div>
        )}

        <section className={inspectorOnly ? "q-item-inspector" : "flex flex-col rounded-2xl border border-gray-200 bg-white p-5 shadow-sm"}>
          {!selected ? (
            <div className="flex flex-1 items-center justify-center p-8 text-sm text-gray-500">Select an item to add its drawing.</div>
          ) : (
            <>
              {inspectorOnly ? (
                <div className="q-item-inspector__header">
                  <div className="q-item-inspector__header-main">
                    <div className="q-item-inspector__title-row">
                      <h3 className="q-item-inspector__title" title={selected.itemName}>
                        {selected.itemName}
                      </h3>
                      <div className="q-item-inspector__header-badges">
                        <span className="q-item-inspector__badge q-item-inspector__badge--catalog">
                          {selected.category || "Item"}
                        </span>
                      </div>
                    </div>
                    <p className="q-item-inspector__subtitle">
                      Qty {selected.qty} · {selected.unit || "Pieces"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedIndex((index) => Math.max(0, index - 1))}
                      disabled={selectedIndex === 0}
                      className="p-1 rounded hover:bg-white/20 text-white disabled:opacity-40 cursor-pointer"
                      aria-label="Previous item"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="text-[11px] font-semibold text-white/90 min-w-[36px] text-center">
                      {selectedIndex + 1} / {items.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedIndex((index) => Math.min(items.length - 1, index + 1))}
                      disabled={selectedIndex >= items.length - 1}
                      className="p-1 rounded hover:bg-white/20 text-white disabled:opacity-40 cursor-pointer"
                      aria-label="Next item"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                  {onClose && <InspectorCloseButton onClick={onClose} />}
                </div>
              ) : (
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-gray-900">Item {selectedIndex + 1}</h3>
                    <p className="text-sm text-gray-500">{selected.itemName}</p>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-gray-500">
                    <button
                      type="button"
                      onClick={() => setSelectedIndex((index) => Math.max(0, index - 1))}
                      disabled={selectedIndex === 0}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-gray-50 disabled:opacity-40"
                      aria-label="Previous item"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="min-w-[52px] text-center text-xs font-medium">
                      {selectedIndex + 1} of {items.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedIndex((index) => Math.min(items.length - 1, index + 1))}
                      disabled={selectedIndex >= items.length - 1}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-gray-50 disabled:opacity-40"
                      aria-label="Next item"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    {onClose && (
                      <button
                        type="button"
                        onClick={onClose}
                        className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 hover:bg-gray-100 hover:text-gray-900 transition-colors cursor-pointer"
                        aria-label="Close inspector"
                        title="Close"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className={inspectorOnly ? "q-item-inspector__body" : ""}>
              {inspectorOnly && (
                <section className="q-insp-section">
                  <h4 className="q-insp-section__title">Item Details</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-[9px]">
                    <QuotationTextField
                      id="rfq-insp-name"
                      label="Item Name"
                      required
                      value={selected.itemName}
                      locked
                    />
                    <QuotationTextField
                      id="rfq-insp-category"
                      label="Category"
                      value={selected.category || "General"}
                      locked
                    />
                    <QuotationTextField
                      id="rfq-insp-target-price"
                      label="Target Price (£)"
                      value={selected.targetPrice != null ? `£${Number(selected.targetPrice).toFixed(2)}` : "Optional"}
                      locked
                    />
                    <QuotationTextField
                      id="rfq-insp-qty"
                      label="Qty"
                      value={String(selected.qty)}
                      locked
                    />
                    <QuotationTextField
                      id="rfq-insp-lead-time"
                      label="Lead Time"
                      value={selected.leadTime || "—"}
                      locked
                    />
                    <QuotationTextField
                      id="rfq-insp-stock"
                      label="In Stock"
                      value={`${selected.inStock ?? 0} ${selected.unit || "Pieces"}`}
                      locked
                    />
                    <QuotationTextField
                      id="rfq-insp-material"
                      label="Material"
                      value={selected.material}
                      onChange={(val) => onChangeItem(selected.itemId, { material: val })}
                    />
                    <QuotationTextField
                      id="rfq-insp-specs"
                      label="Specifications"
                      value={selected.specifications}
                      onChange={(val) => onChangeItem(selected.itemId, { specifications: val })}
                    />
                  </div>
                </section>
              )}
              <div className={inspectorOnly ? "p-4 sm:p-5" : ""}>

              <div
                onDragEnter={onDragEnter}
                onDragOver={onDragOver}
                onDragLeave={onDragLeave}
                onDrop={onDrop}
                className={`relative flex flex-col ${
                  drawing && previewPath
                    ? ""
                    : `h-[min(520px,68vh)] items-center justify-center rounded-xl border border-dashed px-6 py-8 text-center ${
                        dragOver ? "border-[#E11D48] bg-[#FDF2F2]" : "border-gray-300 bg-[#FAFAFA]"
                      }`
                }`}
              >
                <input
                  ref={inputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) void uploadDrawing(e.target.files);
                  }}
                />
                {files.length > 0 && (
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    {files.map((file, index) => {
                      const active = file.path === drawing?.path;
                      return (
                        <button
                          key={`${file.path}-${index}`}
                          type="button"
                          onClick={() => setFileIndex(index)}
                          className={`inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-xs font-semibold ${
                            active ? "border-[#E11D48] bg-[#FDECEC] text-[#C81E1E]" : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                          }`}
                        >
                          <Paperclip className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{file.name || "Document"}</span>
                          {file.source === "item" && <span className="shrink-0 text-[10px] font-medium text-gray-400">Item</span>}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => inputRef.current?.click()}
                      disabled={uploading}
                      className="inline-flex items-center gap-1 rounded-lg border border-dashed border-gray-300 px-2.5 py-1.5 text-xs font-semibold text-gray-600 hover:border-[#E11D48] hover:text-[#C81E1E]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {uploading ? "Uploading..." : "Add file"}
                    </button>
                  </div>
                )}
                {drawing && previewPath ? (
                  <RfqDocumentPreview url={previewPath} name={drawing.name || "Document"} />
                ) : (
                  <button type="button" onClick={() => inputRef.current?.click()} className="flex flex-col items-center" disabled={uploading}>
                    <FilePlus className="h-8 w-8 text-gray-300" />
                    <span className="mt-3 text-sm font-semibold text-gray-700">Documents</span>
                    <span className="mt-1 text-xs text-gray-500">
                      {uploading ? "Uploading..." : "Click to add files or drop them here"}
                    </span>
                    <span className="mt-1 text-[11px] text-gray-400">Several files can be attached. Item documents load automatically.</span>
                  </button>
                )}
                {drawing && (
                  <div className="mt-3 flex items-center justify-center gap-3 text-xs font-semibold">
                    <button type="button" onClick={() => inputRef.current?.click()} className="text-[#C81E1E] hover:underline">
                      Add more
                    </button>
                    <button type="button" onClick={removeActiveFile} className="text-gray-500 hover:underline">
                      Remove
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  disabled={!canDraw}
                  title={drawing && !canDraw ? "Drawing is available for images and PDF files" : undefined}
                  onClick={() => canDraw && setEditing(true)}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold ${
                    canDraw ? "bg-[#FDECEC] text-[#C81E1E] hover:bg-[#fbd5d5]" : "cursor-not-allowed bg-gray-100 text-gray-400"
                  }`}
                >
                  <Pencil className="h-4 w-4" />
                  Edit Drawing
                </button>
              </div>

              {legacyFiles.length > 0 && (
                <div className="mt-3 rounded-xl border border-amber-100 bg-amber-50/70 p-3">
                  <p className="text-xs font-semibold text-amber-950">Earlier files were attached to the whole RFQ</p>
                  <ul className="mt-2 space-y-1.5">
                    {legacyFiles.map((file) => (
                      <li key={file.path} className="flex items-center justify-between gap-2 text-xs text-amber-950">
                        <span className="truncate">{file.name}</span>
                        <button
                          type="button"
                          onClick={() => onUseLegacyFile(selected.itemId, file)}
                          className="shrink-0 font-semibold text-[#C81E1E] hover:underline"
                        >
                          Use on this item
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {!inspectorOnly && (
              <div className="mt-6 border-t border-gray-100 pt-4">
                <h4 className="text-sm font-bold text-gray-900">Description</h4>
                <textarea
                  value={selected.description}
                  onChange={(e) => onChangeItem(selected.itemId, { description: e.target.value })}
                  rows={2}
                  placeholder="Item Description"
                  className="mt-2 w-full resize-none bg-transparent text-sm text-gray-500 outline-none placeholder:text-gray-400"
                />
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <label className="block text-xs font-semibold text-gray-700">
                    Quantity
                    <input
                      type="number"
                      min={1}
                      value={selected.qty}
                      onChange={(e) => onChangeItem(selected.itemId, { qty: Math.max(1, Number(e.target.value) || 1) })}
                      className={`mt-1.5 ${fieldClass}`}
                    />
                  </label>
                  <label className="block text-xs font-semibold text-gray-700">
                    Unit
                    <input
                      value={selected.unit}
                      onChange={(e) => onChangeItem(selected.itemId, { unit: e.target.value })}
                      placeholder="Unit"
                      className={`mt-1.5 ${fieldClass}`}
                    />
                  </label>
                  <label className="block text-xs font-semibold text-gray-700">
                    Material
                    <input
                      value={selected.material}
                      onChange={(e) => onChangeItem(selected.itemId, { material: e.target.value })}
                      placeholder="Material"
                      className={`mt-1.5 ${fieldClass}`}
                    />
                  </label>
                  <label className="block text-xs font-semibold text-gray-700">
                    Specifications
                    <input
                      value={selected.specifications}
                      onChange={(e) => onChangeItem(selected.itemId, { specifications: e.target.value })}
                      placeholder="Specifications"
                      className={`mt-1.5 ${fieldClass}`}
                    />
                  </label>
                </div>
              </div>
              )}
              </div>
              </div>
            </>
          )}
        </section>
      </div>

      {!inspectorOnly && (
        <label className="block text-sm font-semibold text-gray-900">
          Internal Notes
          <textarea
            value={internalNotes}
            onChange={(e) => onInternalNotesChange(e.target.value)}
            rows={3}
            placeholder="Internal tracking notes..."
            className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-normal text-gray-800 outline-none focus:border-[#E11D48]/40 focus:ring-2 focus:ring-[#E11D48]/15"
          />
        </label>
      )}

      {addOpen &&
        createPortal(
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4">
            <div className="flex max-h-[80vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
                <h3 className="text-base font-bold text-gray-900">Add Item</h3>
                <button type="button" onClick={() => setAddOpen(false)} className="text-gray-400 hover:text-gray-700" aria-label="Close">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="border-b border-gray-100 px-4 py-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    autoFocus
                    value={addQuery}
                    onChange={(e) => setAddQuery(e.target.value)}
                    placeholder="Search items..."
                    className="w-full rounded-xl border border-gray-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#E11D48]/40"
                  />
                </div>
              </div>
              <div className="flex-1 overflow-y-auto">
                {catalogChoices.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-gray-500">No matching items.</p>
                ) : (
                  catalogChoices.slice(0, 40).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onAddCatalogItem(item);
                        setSelectedIndex(items.length);
                        setAddOpen(false);
                      }}
                      className="flex w-full items-center gap-3 border-b border-gray-50 px-4 py-3 text-left hover:bg-gray-50"
                    >
                      <span className="flex h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-gray-50 text-[#E11D48]">
                        {item.itemImage ? (
                          <AuthenticatedThumb
                            url={normalizeUploadPath(item.itemImage) || item.itemImage}
                            alt=""
                            className="h-full w-full object-cover"
                            fallback={<Package className="h-4 w-4" />}
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center">
                            <Package className="h-4 w-4" />
                          </span>
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-gray-900">{item.itemName || "Item"}</span>
                        <span className="block truncate text-xs text-gray-500">{item.itemId || item.speciality || "Catalog"}</span>
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {editing && selected && drawing && isDrawableFile(drawing.path, drawing.name) && (
        <RfqDrawingEditor
          itemLabel={`Item ${selectedIndex + 1}`}
          itemSubtitle={selected.itemName}
          drawing={drawing}
          onCancel={() => setEditing(false)}
          onSave={(next) => {
            const attachments = files.map((file, index) => (index === fileIndex ? next : file));
            onChangeItem(selected.itemId, { attachments, drawing: next });
            setEditing(false);
            toast.success("Drawing saved");
          }}
        />
      )}
    </div>
  );
};
