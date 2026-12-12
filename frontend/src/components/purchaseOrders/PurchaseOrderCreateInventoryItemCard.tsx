import React, { useState } from "react";
import { X } from "lucide-react";
import toast from "react-hot-toast";
import { api } from "../../lib/api";
import { documentAlreadyAttached, type LineDocumentFile } from "../../lib/lineDocuments";
import { getCurrencySymbol } from "../../lib/quotationMath";
import { PoItemSearchField } from "./PoItemSearchField";
import { QInput } from "../quotations/design/QField";
import { QuotationItemAttachmentsField } from "../quotations/QuotationItemAttachmentsField";
import type { CatalogItem } from "../../types/quotation.types";

export type PurchaseOrderCreateLinePayload = {
  itemId: number;
  itemNumber: string;
  itemSubtitle?: string;
  itemDescription: string;
  unitPrice: number;
  orderQuantity: number;
  attachments: LineDocumentFile[];
};

type Props = {
  currencyCode?: string;
  onClose: () => void;
  onAdd: (payload: PurchaseOrderCreateLinePayload) => void | Promise<void>;
};

export const PurchaseOrderCreateInventoryItemCard: React.FC<Props> = ({
  currencyCode = "GBP",
  onClose,
  onAdd,
}) => {
  const [itemNumber, setItemNumber] = useState("");
  const [selected, setSelected] = useState<CatalogItem | null>(null);
  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState<number>(0);
  const [attachedFiles, setAttachedFiles] = useState<LineDocumentFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSelect = (it: CatalogItem) => {
    const num = String(it.itemId || it.itemName || it.itemTitle || "").trim();
    setSelected(it);
    setItemNumber(num);
    const price = Number(it.perUnitPrice ?? it.default_unit_price ?? 0);
    setUnitPrice(Number.isFinite(price) && price > 0 ? price : 0);
  };

  const handleClearItem = () => {
    setSelected(null);
    setItemNumber("");
    setUnitPrice(0);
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
        form.append("entityType", "PurchaseOrder");
        form.append("file", file);
        const res = await api.post("/api/uploads", form, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        const path = res.data?.filePath || res.data?.path;
        if (!path) throw new Error("Upload failed");
        setAttachedFiles((prev) => [...prev, { name: file.name, path }]);
        toast.success(`Attached "${file.name}"`);
      } catch (err: unknown) {
        const msg =
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          `Failed to upload "${file.name}".`;
        toast.error(msg);
      } finally {
        setUploading(false);
      }
    }
  };

  const handleRemoveFile = (index: number) => {
    setAttachedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const canAdd =
    selected?.id != null &&
    Number.parseInt(quantity, 10) >= 1 &&
    unitPrice > 0 &&
    !uploading &&
    !saving;

  const handleAdd = async () => {
    if (!selected?.id || !canAdd) {
      toast.error("Select an inventory item, quantity, and unit price.");
      return;
    }
    const qty = Math.max(1, parseInt(quantity, 10) || 1);
    setSaving(true);
    try {
      const title = selected.itemName || selected.itemTitle || itemNumber;
      const subtitle = String(selected.itemSubtitle || "").trim();
      const itemDescription = subtitle ? `${title}\n${subtitle}` : title;
      await Promise.resolve(
        onAdd({
          itemId: Number(selected.id),
          itemNumber: itemNumber || title,
          itemSubtitle: subtitle,
          itemDescription,
          unitPrice,
          orderQuantity: qty,
          attachments: attachedFiles,
        })
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="q-quotation-card q-catalog-item-card">
      <div className="bg-[#8B0000] px-4 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between text-white gap-2 sm:gap-3">
        <h2 className="q-card-title truncate !text-white">Create Item</h2>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3.5 sm:p-5 flex flex-col gap-[9px]">
        <PoItemSearchField
          itemNumber={itemNumber}
          selectedId={selected?.id != null ? Number(selected.id) : null}
          currencyCode={currencyCode}
          onSelect={handleSelect}
          onClear={handleClearItem}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-[9px]">
          <QInput
            id="po-create-qty"
            label="Quantity"
            type="number"
            min={1}
            step={1}
            value={quantity}
            onChange={setQuantity}
          />
          <QInput
            id="po-create-unit-price"
            label="Unit Price"
            required
            type="number"
            min="0.01"
            step="0.01"
            prefix={getCurrencySymbol(currencyCode)}
            value={unitPrice || ""}
            onChange={(v) => setUnitPrice(parseFloat(v) || 0)}
          />
        </div>

        <QuotationItemAttachmentsField
          files={attachedFiles}
          uploading={uploading}
          onUpload={handleFileUpload}
          onRemove={handleRemoveFile}
          optional
        />

        <div className="flex justify-end pt-1">
          <button
            type="button"
            disabled={!canAdd}
            onClick={() => void handleAdd()}
            className="q-action-btn-primary px-4 py-2 text-white bg-[#a00000] rounded hover:bg-[#8a0000] disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-xs font-bold"
          >
            {saving ? "Adding…" : "Add to Purchase Order"}
          </button>
        </div>
      </div>
    </div>
  );
};