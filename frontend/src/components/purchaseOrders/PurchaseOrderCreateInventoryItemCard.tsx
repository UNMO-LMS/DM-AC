import React, { useEffect, useRef, useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import toast from "react-hot-toast";
import { api } from "../../lib/api";
import { purchaseOrderService } from "../../api/purchaseOrderService";
import { documentAlreadyAttached, type LineDocumentFile } from "../../lib/lineDocuments";
import { getCurrencySymbol } from "../../lib/quotationMath";
import {
  focusQuotationFieldControl,
  getQuotationFieldFillClass,
} from "../quotations/quotationFieldUtils";
import { QuotationAnchoredMenu } from "../quotations/QuotationAnchoredMenu";
import { CatalogSearchResultRow } from "../quotations/CatalogSearchResultRow";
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
  const searchRef = useRef<HTMLDivElement>(null);
  const [itemNumber, setItemNumber] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<CatalogItem[]>([]);
  const [selected, setSelected] = useState<CatalogItem | null>(null);
  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState<number>(0);
  const [attachedFiles, setAttachedFiles] = useState<LineDocumentFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const q = itemNumber.trim();
    if (!searchOpen || selected || q.length < 1) {
      if (!q) setResults([]);
      return;
    }
    let active = true;
    setSearching(true);
    const t = window.setTimeout(() => {
      purchaseOrderService
        .searchItems(q)
        .then((items) => {
          if (active) setResults((items || []) as CatalogItem[]);
        })
        .catch(() => {
          if (active) {
            setResults([]);
            toast.error("Could not search inventory items");
          }
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [itemNumber, searchOpen, selected]);

  const handleSelect = (it: CatalogItem) => {
    const num = String(it.itemId || it.itemName || it.itemTitle || "").trim();
    setSelected(it);
    setItemNumber(num);
    const price = Number(it.perUnitPrice ?? it.default_unit_price ?? 0);
    setUnitPrice(Number.isFinite(price) && price > 0 ? price : 0);
    setSearchOpen(false);
    setResults([]);
  };

  const handleSearchChange = (val: string) => {
    setSelected(null);
    setItemNumber(val);
    setSearchOpen(true);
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
        <h2 className="text-sm font-bold tracking-tight truncate">Create Item</h2>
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
        <div
          ref={searchRef}
          className={`q-field-box relative ${getQuotationFieldFillClass(itemNumber)} ${
            searchOpen && !selected ? "q-field-box--open" : ""
          }`}
          onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
        >
          <label className="q-field-label" htmlFor="po-create-item-number">
            Item Number <span className="text-red-500">*</span>
          </label>
          <input
            id="po-create-item-number"
            type="text"
            value={itemNumber}
            onChange={(e) => handleSearchChange(e.target.value)}
            onFocus={() => setSearchOpen(true)}
            onBlur={() => window.setTimeout(() => setSearchOpen(false), 150)}
            className="w-full q-field-input bg-transparent outline-none pr-6"
            autoComplete="off"
          />
          <Search
            data-q-field-affordance
            className="q-field-search cursor-pointer"
            strokeWidth={2}
            onClick={() => setSearchOpen(true)}
          />
          <QuotationAnchoredMenu
            anchorRef={searchRef}
            isOpen={searchOpen && !selected && (searching || itemNumber.trim().length > 0)}
            onClose={() => setSearchOpen(false)}
            className="q-catalog-search-menu"
            minPanelWidth={470}
            maxPanelWidth={470}
            maxHeight={156}
          >
            {searching ? (
              <div className="q-anchored-menu__state flex items-center justify-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8B0000]" />
                <span>Searching items…</span>
              </div>
            ) : results.length > 0 ? (
              <div className="q-catalog-search-menu__list" role="presentation">
                {results.map((it) => (
                  <CatalogSearchResultRow
                    key={it.id}
                    item={it}
                    currencyCode={currencyCode}
                    resolveLiveCost={false}
                    onSelect={handleSelect}
                  />
                ))}
              </div>
            ) : itemNumber.trim() ? (
              <div className="q-anchored-menu__state">No inventory items found.</div>
            ) : null}
          </QuotationAnchoredMenu>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-[9px]">
          <div
            className={`q-field-box relative ${getQuotationFieldFillClass(quantity)}`}
            onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
          >
            <label className="q-field-label" htmlFor="po-create-qty">
              Quantity
            </label>
            <input
              id="po-create-qty"
              type="number"
              min={1}
              step={1}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full q-field-input bg-transparent outline-none"
            />
          </div>

          <div
            className={`q-field-box relative ${getQuotationFieldFillClass(String(unitPrice || ""))}`}
            onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
          >
            <label className="q-field-label" htmlFor="po-create-unit-price">
              Unit Price <span className="text-red-500">*</span>
            </label>
            <div className="flex items-center gap-1">
              <span className="q-field-currency">{getCurrencySymbol(currencyCode)}</span>
              <input
                id="po-create-unit-price"
                type="number"
                min="0.01"
                step="0.01"
                value={unitPrice || ""}
                onChange={(e) => setUnitPrice(parseFloat(e.target.value) || 0)}
                className="w-full q-field-input bg-transparent outline-none"
              />
            </div>
          </div>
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