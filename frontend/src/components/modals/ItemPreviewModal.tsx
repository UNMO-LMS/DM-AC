import React, { useEffect, useState } from "react";
import { FileText, Package, ChevronRight, Loader2, X } from "lucide-react";
import { formatMoney } from "../../lib/quotationMath";
import { getItemImageSrc, getItemPreviewSource, isImagePathNormalized } from "../../lib/itemDetailUtils";
import { AttachmentPreview } from "../shared/AttachmentPreview";

interface ItemPreviewModalProps {
  itemId?: number | null;
  onClose: () => void;
  /** Quotation line context — show subcontract attachment when viewing from pricing canvas. */
  isSubcontracted?: boolean;
  subcontractDocument?: string | null;
  lineLeadTime?: string | null;
  lineItem?: any;
}

export const ItemPreviewModal: React.FC<ItemPreviewModalProps> = ({
  itemId,
  onClose,
  isSubcontracted = false,
  subcontractDocument = null,
  lineLeadTime = null,
  lineItem = null,
}) => {
  const [activeTab, setActiveTab] = useState(0);
  const [loading, setLoading] = useState(false);
  const [itemDetails, setItemDetails] = useState<any>(null);
  const [inventory, setInventory] = useState<any>(null);
  const [bom, setBom] = useState<any[]>([]);
  const [quotations, setQuotations] = useState<any[]>([]);
  const [salesOrders, setSalesOrders] = useState<any[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<any[]>([]);

  useEffect(() => {
    const fetchData = async () => {
      if (!itemId) {
        if (lineItem) {
          setItemDetails({
            itemName: lineItem.item_title || lineItem.itemTitle || "Custom Item",
            itemDescription: lineItem.item_subtitle || lineItem.itemSubtitle || "",
            perUnitPrice: lineItem.price || 0,
            sellingPrice: lineItem.price || 0,
            lead_time: lineItem.lead_time || lineItem.leadTime || lineLeadTime,
            itemImage: lineItem.itemImage || null,
            free_issue: Boolean(lineItem.free_issue),
            free_issue_eta: lineItem.free_issue_eta || null,
            is_subcontracted: Boolean(lineItem.is_subcontracted || isSubcontracted),
            subcontract_document: lineItem.subcontract_document || subcontractDocument,
          });
        }
        return;
      }
      setLoading(true);
      try {
        if (activeTab === 0) {
          const detailRes = await fetch(`/api/items/${itemId}`, { credentials: "include" });
          const detailData = await detailRes.json();
          const unwrappedItem = detailData?.item || detailData;
          setItemDetails(unwrappedItem);

          const invRes = await fetch(`/api/items/inventory/${itemId}`, { credentials: "include" });
          const invData = await invRes.json();
          if (invData.ok) {
            setInventory(invData.inventory);
          }
        } else if (activeTab === 1) {
          const bomRes = await fetch(`/api/bom/item/${itemId}`, { credentials: "include" });
          const bomData = await bomRes.json();
          if (bomData.ok) {
            setBom(bomData.bom || []);
          }
        } else if (activeTab === 2) {
          const quoteRes = await fetch(`/api/items/${itemId}/quotations`, { credentials: "include" });
          const quoteData = await quoteRes.json();
          if (quoteData.ok) {
            setQuotations(quoteData.quotations || []);
          }
        } else if (activeTab === 3) {
          const soRes = await fetch(`/api/items/${itemId}/sales-orders`, { credentials: "include" });
          const soData = await soRes.json();
          if (soData.ok) {
            setSalesOrders(soData.salesOrders || []);
          }
        } else if (activeTab === 4) {
          const poRes = await fetch(`/api/items/${itemId}/purchase-orders`, { credentials: "include" });
          const poData = await poRes.json();
          if (poData.ok) {
            setPurchaseOrders(poData.purchaseOrders || []);
          }
        }
      } catch (err) {
        console.error("Failed to load preview data:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [itemId, activeTab]);

  const tabs = ["Item Details", "BOM Components", "Quotations", "Sales Order", "Purchase Order"];

  const AvatarWithFallback = ({ path, name }: { path?: string; name: string }) => {
    const [imgFailed, setImgFailed] = useState(false);
    const initials = (name || "?").substring(0, 2).toUpperCase();
    const ppSrc = path
      ? (path.startsWith("http") || path.startsWith("/") ? path : `/${path}`)
      : null;

    if (ppSrc && !imgFailed) {
      return (
        <img
          src={ppSrc}
          alt={name}
          className="w-full h-full object-cover"
          onError={() => setImgFailed(true)}
        />
      );
    }
    return <span>{initials}</span>;
  };

  const renderTabContent = () => {
    if (loading) {
      return (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <Loader2 className="w-10 h-10 text-[#A00000] animate-spin" />
          <span className="text-sm font-semibold text-gray-500">Loading details...</span>
        </div>
      );
    }

    if (activeTab === 0) {
      if (!itemDetails) return <div className="text-center py-10 text-gray-500">No item details found.</div>;
      const previewSrc = getItemPreviewSource(itemDetails);

      const filename = itemDetails.itemImage
        ? itemDetails.itemImage.split("/").pop()?.split("-").slice(2).join("-") || "item_image.png"
        : "";

      return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
          {/* Image box */}
          <div className="border border-gray-200 rounded-3xl p-6 flex flex-col items-center justify-center bg-gray-50/50 min-h-[300px]">
            {previewSrc ? (
              isImagePathNormalized(itemDetails.itemImage) ? (
                <img
                  src={previewSrc}
                  alt={itemDetails.itemName}
                  className="max-h-[250px] object-contain rounded-2xl transition-transform duration-300 hover:scale-105"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = "none";
                  }}
                />
              ) : (
                <AttachmentPreview path={previewSrc} showName={false} thumbnailClassName="h-[250px] w-full rounded-2xl" showHoverPreview={false} />
              )
            ) : (
              <div className="flex flex-col items-center justify-center py-10">
                <Package className="w-20 h-20 text-gray-300 mb-3" />
                <span className="text-sm font-semibold text-gray-400">item has no image</span>
              </div>
            )}
            {previewSrc && (
              <span className="text-[11px] text-gray-400 font-mono mt-3 flex items-center gap-1.5 select-all">
                <FileText className="w-3.5 h-3.5" />
                {filename || previewSrc.split("/").pop()}
              </span>
            )}
          </div>

          {/* Details fields */}
          <div className="flex flex-col gap-6">
            <div>
              <h3 className="text-2xl font-bold text-gray-900 mb-1">{itemDetails.itemName}</h3>
              <p className="text-sm text-gray-500 font-semibold">{itemDetails.itemSubtitle || "—"}</p>
            </div>

            <div>
              <h4 className="text-xs font-bold text-gray-400 tracking-wider uppercase mb-3">Item Information</h4>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-bold text-gray-500">Item Code</span>
                  <div className="px-4 py-2.5 bg-gray-50 border border-gray-100 rounded-xl text-sm font-semibold text-gray-900">
                    {itemDetails.itemId || itemDetails.item_number || itemDetails.itemNumber || itemDetails.serial_number || (itemDetails.id ? `IT#${String(itemDetails.id).padStart(4, "0")}` : "—")}
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-bold text-gray-500">Item Type</span>
                  <div className="px-4 py-2.5 bg-gray-50 border border-gray-100 rounded-xl text-sm font-semibold text-gray-900 capitalize">
                    {itemDetails.item_type || itemDetails.itemType || (itemDetails as any).type || "—"}
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-bold text-gray-500">Sales Price</span>
                  <div className="px-4 py-2.5 bg-gray-50 border border-gray-100 rounded-xl text-sm font-semibold text-gray-900">
                    {formatMoney(itemDetails.perUnitPrice ?? itemDetails.sellingPrice ?? itemDetails.default_unit_price ?? 0)}
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-bold text-gray-500">Lead Time</span>
                  <div className="px-4 py-2.5 bg-gray-50 border border-gray-100 rounded-xl text-sm font-semibold text-gray-900">
                    {(() => {
                      if (lineLeadTime && String(lineLeadTime).trim()) return String(lineLeadTime).trim();
                      if (itemDetails.lead_time_days != null && Number(itemDetails.lead_time_days) > 0) {
                        return `${itemDetails.lead_time_days} days`;
                      }
                      return (
                        itemDetails.lead_time ||
                        itemDetails.leadTime ||
                        (itemDetails.leadTimeWeeks ? `${itemDetails.leadTimeWeeks} weeks` : "—")
                      );
                    })()}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold text-gray-400 tracking-wider uppercase mb-3">Stock & Availability</h4>
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-[#EBF5FF] border border-[#D0E7FF] rounded-xl p-4 flex flex-col gap-1">
                  <span className="text-[11px] font-bold text-blue-700 uppercase tracking-wider">Available</span>
                  <span className="text-xl font-extrabold text-blue-900">{inventory?.quantityAvailable || 0}</span>
                </div>
                <div className="bg-[#E6F4EA] border border-[#CEEAD6] rounded-xl p-4 flex flex-col gap-1">
                  <span className="text-[11px] font-bold text-green-700 uppercase tracking-wider">On Order</span>
                  <span className="text-xl font-extrabold text-green-900">{inventory?.quantityIncoming || 0}</span>
                </div>
                <div className="bg-[#FEF7E0] border border-[#FEEFC3] rounded-xl p-4 flex flex-col gap-1">
                  <span className="text-[11px] font-bold text-[#B06000] uppercase tracking-wider">Remaining</span>
                  <span className="text-xl font-extrabold text-[#B06000]">{inventory?.quantityOnHand || 0}</span>
                </div>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold text-gray-400 tracking-wider uppercase mb-2">Description</h4>
              <div className="px-4 py-3 bg-gray-50 border border-gray-100 rounded-xl text-sm font-medium text-gray-700 min-h-[80px]">
                {itemDetails.description || "No description provided."}
              </div>
            </div>

            {(isSubcontracted || subcontractDocument) && (
              <div>
                <h4 className="text-xs font-bold text-gray-400 tracking-wider uppercase mb-2">
                  {isSubcontracted ? "Subcontract Document" : "Supporting Document"}
                </h4>
                {subcontractDocument ? (
                  <a
                    href={subcontractDocument.startsWith("/") ? subcontractDocument : `/${subcontractDocument}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl text-sm font-semibold text-amber-900 hover:bg-amber-100 transition-colors"
                  >
                    <FileText className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {subcontractDocument.split("/").pop() || "Attached PDF"}
                    </span>
                  </a>
                ) : (
                  <div className="px-4 py-3 bg-gray-50 border border-dashed border-gray-200 rounded-xl text-sm text-gray-500">
                    No document attached for this line item.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      );
    }

    if (activeTab === 1) {
      return (
        <div className="flex flex-col gap-4">
          <div>
            <h3 className="text-lg font-bold text-gray-900">Bill of Materials</h3>
            <p className="text-xs text-gray-500 font-semibold mt-0.5">{bom.length} components required for this item assembly</p>
          </div>
          {bom.length === 0 ? (
            <div className="text-center py-12 text-sm text-gray-400 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200">
              No components configured in Bill of Materials for this item.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {bom.map((b) => {
                const img = b.componentItem?.itemImage;
                const imgSrc = getItemImageSrc(img);
                const isMaterial = b.componentItem?.itemType === "Buy Only" || b.componentItem?.itemType === "Buy Sell" || b.componentItem?.itemType === "Buy Lot Tracked";
                return (
                  <div
                    key={b.id}
                    className="border border-gray-200 hover:border-red-200 rounded-2xl px-5 py-4 flex items-center justify-between transition-all duration-200"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-gray-50 overflow-hidden flex items-center justify-center shrink-0 border border-gray-100 relative">
                        {imgSrc ? (
                          isImagePathNormalized(img) ? (
                            <img src={imgSrc} className="w-full h-full object-cover animate-fade-in" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                          ) : (
                            <AttachmentPreview path={imgSrc} showName={false} compact thumbnailClassName="w-12 h-12 rounded-xl" showHoverPreview={false} />
                          )
                        ) : (
                          <Package className="w-5 h-5 text-gray-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-gray-900 truncate">{b.componentItem?.itemName}</p>
                        <p className="text-xs text-gray-400 font-bold truncate mt-0.5">{b.componentItem?.itemId || "—"}</p>
                        <div className="flex items-center gap-2 mt-2">
                          <span className="px-2.5 py-0.5 bg-gray-100 text-gray-700 rounded-full text-[10px] font-extrabold uppercase">
                            {Number(b.quantityPerUnit)} {b.unitOfMeasure || b.componentItem?.unit_of_measure || "pcs"}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${isMaterial
                            ? "bg-blue-50 text-blue-700 border border-blue-100"
                            : "bg-purple-50 text-purple-700 border border-purple-100"
                            }`}>
                            {b.componentItem?.itemType || "Component"}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <span className="text-xs text-gray-400 font-semibold">
                        {new Date(b.createdAt || Date.now()).toLocaleDateString("en-GB", {
                          day: "numeric",
                          month: "long",
                          year: "numeric"
                        })}
                      </span>
                      <ChevronRight className="w-4 h-4 text-gray-400" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    const renderLinkageList = (list: any[], type: "QT" | "SO" | "PO") => {
      const title = type === "QT" ? "Quotation" : type === "SO" ? "Sales Order" : "Purchase Order";
      const desc = type === "QT" ? "quotations are linked to this item" : type === "SO" ? "sales orders are linked to this item" : "purchase orders are linked to this item";

      return (
        <div className="flex flex-col gap-4">
          <div>
            <h3 className="text-lg font-bold text-gray-900">{title}</h3>
            <p className="text-xs text-gray-500 font-semibold mt-0.5">{list.length} {desc}</p>
          </div>
          {list.length === 0 ? (
            <div className="text-center py-12 text-sm text-gray-400 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200">
              No {title.toLowerCase()}s linked to this item yet.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {list.map((x) => {
                const codeStr = type === "QT" ? x.quotationNumber : type === "SO" ? x.salesOrderNumber : x.purchaseOrderNumber;
                const contactName = type === "QT" || type === "SO" ? x.customerName : x.vendorName;
                const statusStr = x.status || "Pending";
                const isApproved = ["approved", "completed", "received", "shipped"].includes(statusStr.toLowerCase());
                const isDraft = ["draft", "pending", "ordered"].includes(statusStr.toLowerCase());

                const dateStr = x.quotedDate || x.orderDate || Date.now();
                const displayTotal = type === "PO" ? x.itemSubtotal || x.itemTotal : x.itemTotal || x.orderTotal;

                return (
                  <div
                    key={x.quotationItemId || x.salesOrderItemId || x.purchaseOrderItemId || x.id}
                    className="border border-gray-200 hover:border-red-200 rounded-2xl px-5 py-4 flex items-center justify-between transition-all duration-200"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-gray-100 overflow-hidden flex items-center justify-center shrink-0 border border-gray-200 text-xs font-bold text-gray-600">
                        <AvatarWithFallback path={x.customerProfilePicture || x.profilePicture} name={contactName} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-gray-900 truncate">{codeStr}</p>
                        <p className="text-xs text-gray-400 font-semibold truncate mt-0.5">{contactName}</p>
                        <div className="flex items-center gap-2 mt-2">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${isApproved
                            ? "bg-green-50 text-green-700 border-green-100"
                            : isDraft
                              ? "bg-amber-50 text-amber-700 border-amber-100"
                              : "bg-red-50 text-red-700 border-red-100"
                            }`}>
                            {statusStr}
                          </span>
                          <span className="px-2.5 py-0.5 bg-gray-50 text-gray-500 rounded-full text-[10px] font-extrabold uppercase border border-gray-150">
                            {x.itemQuantity != null ? `${x.itemQuantity} units` : ""}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        <p className="text-[15px] font-extrabold text-gray-900">{formatMoney(displayTotal)}</p>
                        <p className="text-[10px] text-gray-400 font-semibold mt-0.5">
                          {new Date(dateStr).toLocaleDateString("en-GB", {
                            day: "numeric",
                            month: "short",
                            year: "numeric"
                          })}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-gray-400" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    };

    if (activeTab === 2) return renderLinkageList(quotations, "QT");
    if (activeTab === 3) return renderLinkageList(salesOrders, "SO");
    if (activeTab === 4) return renderLinkageList(purchaseOrders, "PO");

    return null;
  };

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-3xl w-full max-w-5xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200">
        <div className="px-8 py-5 border-b border-gray-150 flex items-center justify-between">
          <h3 className="text-lg font-bold text-gray-900">Item Preview</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Headers */}
        <div className="flex items-center gap-3 px-8 py-4 border-b border-gray-100 bg-gray-50/50 overflow-x-auto select-none shrink-0">
          {tabs.map((tab, idx) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(idx)}
              className={`px-5 py-2.5 text-xs font-bold rounded-xl transition-all duration-200 whitespace-nowrap uppercase ${activeTab === idx
                ? "bg-[#A00000] text-white shadow-md shadow-[#A00000]/10"
                : "bg-white border border-gray-200 text-gray-700 hover:bg-gray-50"
                }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-8 min-h-[400px]">
          {renderTabContent()}
        </div>
      </div>
    </div>
  );
};
