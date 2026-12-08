import React, { useEffect, useState } from "react";
import { Search, X, Loader2, Package, Check } from "lucide-react";
import toast from "react-hot-toast";
import { quotationService } from "../../api/quotationService";
import type { CatalogItem, QuotationLineItem } from "../../types/quotation.types";
import { formatMoney } from "../../lib/quotationMath";

interface Props {
  open: boolean;
  onClose: () => void;
  currencyCode?: string;
  quotationStatus?: string;
  onAddItem: (item: QuotationLineItem) => void;
}

export const AddItemModal: React.FC<Props> = ({
  open,
  onClose,
  currencyCode = "GBP",
  quotationStatus = "Draft",
  onAddItem,
}) => {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<CatalogItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<CatalogItem | null>(null);
  const [quantity, setQuantity] = useState("1");
  const [markupPct, setMarkupPct] = useState("0.00%");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setResults([]);
      setSelectedItem(null);
      setQuantity("1");
      setMarkupPct("0.00%");
      return;
    }

    // Load initial recommendations or empty search
    void doSearch("");
  }, [open]);

  const doSearch = async (searchTerm: string) => {
    setLoading(true);
    try {
      const items = await quotationService.searchItems(searchTerm.trim(), true, false);
      setResults(items || []);
    } catch {
      // Fallback
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  const handleQueryChange = (val: string) => {
    setQuery(val);
    void doSearch(val);
  };

  const handleSelect = (item: CatalogItem) => {
    setSelectedItem(item);
  };

  const handleAdd = async () => {
    if (!selectedItem) {
      toast.error("Please select an item from the list.");
      return;
    }

    const qty = Math.max(1, parseInt(quantity, 10) || 1);
    const parsedMarkup = parseFloat(markupPct.replace(/%/g, "")) || 0;

    setAdding(true);
    try {
      let unitCost = Number(selectedItem.perUnitPrice || selectedItem.default_unit_price) || 0;
      let hasBom = false;
      let hasRouting = false;
      let bomComponents: any[] = [];
      let routingOperations: any[] = [];

      try {
        const costRes = await quotationService.getItemCost(selectedItem.id, qty);
        if (costRes && typeof costRes.totalCost === "number" && qty > 0) {
          unitCost = costRes.totalCost / qty;
          hasBom = Boolean(costRes.hasBom);
          hasRouting = Boolean(costRes.hasRouting);
          bomComponents = costRes.bomComponents || [];
          routingOperations = costRes.routingOperations || [];
        }
      } catch {
        // Use default per-unit price
      }

      const newLine: QuotationLineItem = {
        key: Math.random().toString(36).slice(2, 10),
        item_title: selectedItem.itemName || selectedItem.itemTitle || "Untitled Item",
        item_subtitle: selectedItem.itemSubtitle || "",
        itemId: selectedItem.id,
        quantity: qty,
        price: unitCost,
        total: unitCost * qty,
        pricingMode: "calculator",
        is_subcontracted: false,
        vendor_id: null,
        markup_pct: parsedMarkup > 0 ? parsedMarkup : null,
        documents: [],
        subcontract_document: null,
        notes: null,
        item_notes: null,
        isWon: quotationStatus.toLowerCase() === "partially won" ? false : true,
        lead_time: null,
        leadTime: null,
        temp_bom: null,
        hasBom,
        hasRouting,
        bomComponents,
        routingOperations,
      };

      onAddItem(newLine);
      toast.success(`"${newLine.item_title}" added to quotation.`);
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to add item.");
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-200">
      <div
        className="w-full max-w-2xl bg-white rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-item-modal-title"
      >
        {/* Header */}
        <div className="bg-[#8B0000] px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between text-white shrink-0">
          <h2 id="add-item-modal-title" className="text-sm sm:text-base font-semibold tracking-wide flex items-center gap-2">
            <Package className="w-5 h-5" />
            <span>Add Catalog Item</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-white/20 text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-6 flex-1 overflow-y-auto space-y-4">
          {/* Search Box */}
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => handleQueryChange(e.target.value)}
              placeholder="Search items by part number, name, or description..."
              className="w-full pl-10 pr-4 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#8B0000] focus:border-[#8B0000] transition-colors"
              autoFocus
            />
          </div>

          {/* Results List */}
          <div className="border border-gray-200 rounded-lg max-h-[260px] overflow-y-auto divide-y divide-gray-100">
            {loading ? (
              <div className="p-6 text-center text-sm text-gray-400 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#8B0000]" />
                <span>Searching items...</span>
              </div>
            ) : results.length === 0 ? (
              <div className="p-6 text-center text-xs text-gray-500">
                No catalog items found matching &quot;{query}&quot;.
              </div>
            ) : (
              results.map((it) => {
                const isSelected = selectedItem?.id === it.id;
                const unitPrice = Number(it.perUnitPrice || it.default_unit_price) || 0;

                return (
                  <div
                    key={it.id}
                    onClick={() => handleSelect(it)}
                    className={`p-3.5 flex items-center justify-between cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-red-50/70 border-l-4 border-l-[#8B0000]"
                        : "hover:bg-gray-50"
                    }`}
                  >
                    <div className="min-w-0 pr-4">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-gray-900 truncate">
                          {it.itemName || it.itemTitle}
                        </span>
                        {it.inventory_category && (
                          <span className="text-[10px] font-medium bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                            {it.inventory_category}
                          </span>
                        )}
                      </div>
                      {it.itemSubtitle && (
                        <p className="text-xs text-gray-500 truncate mt-0.5">{it.itemSubtitle}</p>
                      )}
                    </div>
                    <div className="shrink-0 flex items-center gap-3">
                      <span className="text-xs font-semibold text-gray-700">
                        {formatMoney(unitPrice, currencyCode)}
                      </span>
                      {isSelected && (
                        <div className="w-5 h-5 rounded-full bg-[#8B0000] text-white flex items-center justify-center">
                          <Check className="w-3.5 h-3.5" />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Quantity & Markup Row */}
          {selectedItem && (
            <div className="p-3.5 sm:p-4 bg-gray-50 rounded-lg border border-gray-200 grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 animate-in fade-in duration-150">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-gray-700">Quantity</label>
                <input
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-[#8B0000] focus:border-[#8B0000]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-gray-700">Markup (%)</label>
                <input
                  type="text"
                  value={markupPct}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/%/g, "").trim();
                    if (clean === "" || /^\d*\.?\d*$/.test(clean)) {
                      setMarkupPct(clean ? `${clean}%` : "");
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-[#8B0000] focus:border-[#8B0000]"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 sm:py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-2.5 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-100 transition-colors cursor-pointer text-center"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleAdd}
            disabled={!selectedItem || adding}
            className="w-full sm:w-auto px-5 py-2 text-xs font-semibold text-white bg-[#8B0000] rounded-md hover:bg-[#730000] transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            <span>Add Item</span>
          </button>
        </div>
      </div>
    </div>
  );
};

