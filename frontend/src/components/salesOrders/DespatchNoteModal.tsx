import React, { useState, useEffect, useMemo } from "react";
import {
  X,
  FileText,
  Download,
  History,
  Save,
  Package,
  Clock,
  User,
  Loader2,
  Pencil,
} from "lucide-react";
import toast from "react-hot-toast";
import { despatchNoteService } from "../../api/despatchNoteService";
import type {
  DespatchNoteData,
  DespatchNoteHistoryEntry,
} from "../../api/despatchNoteService";
import { PdfBlobViewer } from "../shared/PdfBlobViewer";
import { ShipmentDocumentNumber } from "../../lib/shipmentDocumentNumber";
import { normalizeInvoiceRevisionInput, formatInvoiceRevisionLabel } from "../../lib/invoiceRevision";

interface DespatchNoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  salesOrderId: number;
  salesOrderNumber?: string;
  despatchNoteId?: number | null;
}

export const DespatchNoteModal: React.FC<DespatchNoteModalProps> = ({
  isOpen,
  onClose,
  salesOrderId,
  salesOrderNumber,
  despatchNoteId,
}) => {
  const [activeTab, setActiveTab] = useState<"details" | "history" | "preview">("details");
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [generatingPdf, setGeneratingPdf] = useState<boolean>(false);

  const [data, setData] = useState<DespatchNoteData | null>(null);
  const [history, setHistory] = useState<DespatchNoteHistoryEntry[]>([]);

  // Form fields
  const [length, setLength] = useState<string>("");
  const [width, setWidth] = useState<string>("");
  const [height, setHeight] = useState<string>("");
  const [weight, setWeight] = useState<string>("");
  const [boxDimensionsText, setBoxDimensionsText] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [revisionDraft, setRevisionDraft] = useState<string>("01");
  const [previewVersion, setPreviewVersion] = useState<number | undefined>(undefined);

  useEffect(() => {
    if (isOpen && salesOrderId) {
      loadData();
    }
  }, [isOpen, salesOrderId, despatchNoteId]);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await despatchNoteService.getDespatchNote(salesOrderId, despatchNoteId || undefined);
      if (res?.ok && res.despatchNote) {
        const dn = res.despatchNote;
        if (dn.isDraft && !despatchNoteId) {
          toast.error("Record a shipment first to create a dispatch note and deduct warehouse stock.");
          onClose();
          return;
        }
        setData(dn);
        setLength(dn.packageLength || "");
        setWidth(dn.packageWidth || "");
        setHeight(dn.packageHeight || "");
        setWeight(dn.packageWeight || "");
        setBoxDimensionsText(dn.boxDimensionsText || "");
        setNotes(dn.notes || "");
        setRevisionDraft(
          normalizeInvoiceRevisionInput(
            dn.revisionNo || (dn.version != null ? String(dn.version) : "01")
          )
        );
      }
      const noteId = despatchNoteId || res.despatchNote?.id;
      const histRes = await despatchNoteService.getHistory(salesOrderId, noteId);
      if (histRes?.ok) {
        setHistory(histRes.history || []);
      }
    } catch (err: any) {
      console.error("Failed to load dispatch note:", err);
      toast.error(err?.response?.data?.message || "Failed to load dispatch note details");
    } finally {
      setLoading(false);
    }
  };

  const savedRevision = normalizeInvoiceRevisionInput(
    data?.revisionNo || (data?.version != null ? String(data.version) : "01")
  );
  const usedRevisions = useMemo(() => {
    const used = new Set<string>();
    used.add(savedRevision);
    for (const h of history) {
      used.add(
        normalizeInvoiceRevisionInput(
          h.revisionNo || (h.version != null ? String(h.version) : "01")
        )
      );
    }
    return used;
  }, [history, savedRevision]);

  const normalizedDraftRev = normalizeInvoiceRevisionInput(revisionDraft);
  const revisionReuseBlocked =
    normalizedDraftRev !== savedRevision && usedRevisions.has(normalizedDraftRev);

  // Auto-format box dimensions text if user edits individual fields and hasn't manually overridden
  const handleDimensionChange = (l: string, w: string, h: string, wt: string) => {
    setLength(l);
    setWidth(w);
    setHeight(h);
    setWeight(wt);
    if (l && w && h) {
      const formatted = `${l} × ${w} × ${h} cm${wt ? ` (weight approx. ${wt.includes('kg') || wt.includes('lb') ? wt : `${wt} kgs`})` : ''}`;
      setBoxDimensionsText(formatted);
    }
  };

  const handleSave = async (showSuccess = true): Promise<DespatchNoteData | null> => {
    const nextRev = normalizeInvoiceRevisionInput(revisionDraft);
    if (nextRev !== savedRevision && usedRevisions.has(nextRev)) {
      toast.error(`Revision ${nextRev} was already used. Enter a new revision number.`);
      return null;
    }
    setSaving(true);
    try {
      const payload: any = {
        id: data?.id,
        despatchNoteId: data?.id,
        packageLength: length,
        packageWidth: width,
        packageHeight: height,
        packageWeight: weight,
        boxDimensionsText: boxDimensionsText.trim(),
        notes: notes.trim(),
        revisionNo: nextRev,
      };
      const res = await despatchNoteService.saveDespatchNote(salesOrderId, payload);
      if (res?.ok && res.despatchNote) {
        setData(res.despatchNote);
        setRevisionDraft(
          normalizeInvoiceRevisionInput(
            res.despatchNote.revisionNo ||
              (res.despatchNote.version != null ? String(res.despatchNote.version) : nextRev)
          )
        );
        if (showSuccess) {
          toast.success(res.message || "Dispatch note saved successfully");
        }
        // Refresh history
        const histRes = await despatchNoteService.getHistory(salesOrderId, res.despatchNote.id);
        if (histRes?.ok) {
          setHistory(histRes.history || []);
        }
        return res.despatchNote;
      }
      return null;
    } catch (err: any) {
      console.error("Failed to save dispatch note:", err);
      toast.error(err?.response?.data?.message || "Failed to save dispatch note");
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPdf = async (version?: number) => {
    setGeneratingPdf(true);
    try {
      // Auto save latest changes before generating if we are downloading current version
      if (version === undefined) {
        await handleSave(false);
      }
      const blob = await despatchNoteService.downloadPdfBlob(salesOrderId, version, data?.id);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const verSuffix = version ? `_Rev${String(version).padStart(2, "0")}` : (data?.version ? `_Rev${String(data.version).padStart(2, "0")}` : "");
      a.download = `DispatchNote_${data?.despatchNumber || salesOrderNumber || salesOrderId}${verSuffix}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success("Dispatch note PDF downloaded");
    } catch (err: any) {
      console.error("Failed to download PDF:", err);
      toast.error(err?.response?.data?.message || "Failed to generate Dispatch Note PDF");
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handlePreviewPdf = async (version?: number) => {
    setGeneratingPdf(true);
    try {
      if (version === undefined) {
        await handleSave(false);
      }
      setPreviewVersion(version);
      setActiveTab("preview");
    } catch (err: any) {
      console.error("Failed to preview PDF:", err);
      toast.error("Failed to generate PDF preview");
    } finally {
      setGeneratingPdf(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between bg-gradient-to-r from-red-700 via-red-800 to-rose-900 text-white">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white/10 rounded-xl">
              <Package className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold tracking-tight">Dispatch Note</h3>
                {data && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-white/20 text-white">
                    {formatInvoiceRevisionLabel(revisionDraft)}
                  </span>
                )}
              </div>
              <p className="text-xs text-red-100 font-medium flex flex-wrap items-center gap-x-1">
                <ShipmentDocumentNumber
                  value={data?.despatchNumber || `DN-${salesOrderNumber || salesOrderId}`}
                  baseClassName="text-red-100"
                  suffixClassName="text-white font-bold"
                />
                <span>· Sales Order #{data?.salesOrderNumber || salesOrderNumber || salesOrderId}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Tab navigation */}
            <div className="flex bg-black/20 p-1 rounded-lg text-xs font-medium mr-2">
              <button
                type="button"
                onClick={() => setActiveTab("details")}
                className={`px-3 py-1.5 rounded-md transition-all ${
                  activeTab === "details"
                    ? "bg-white text-red-800 shadow-sm font-semibold"
                    : "text-white/80 hover:text-white"
                }`}
              >
                Details & Form
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("history")}
                className={`px-3 py-1.5 rounded-md transition-all flex items-center gap-1 ${
                  activeTab === "history"
                    ? "bg-white text-red-800 shadow-sm font-semibold"
                    : "text-white/80 hover:text-white"
                }`}
              >
                <History className="w-3.5 h-3.5" />
                Audit Trail ({history.length})
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-gray-500">
              <Loader2 className="w-8 h-8 animate-spin text-red-600 mb-3" />
              <p className="text-sm font-medium">Loading Dispatch Note details…</p>
            </div>
          ) : activeTab === "preview" ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setActiveTab("details")}
                  className="text-xs font-semibold text-red-700 hover:text-red-800 flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-red-50 transition-colors"
                >
                  ← Back to Dispatch Note Details
                </button>
              </div>
              <div className="h-[600px] border border-gray-200 rounded-xl overflow-hidden shadow-inner">
                <PdfBlobViewer
                  url={despatchNoteService.getPdfUrl(salesOrderId, previewVersion, data?.id)}
                  title={`Dispatch Note - ${data?.despatchNumber || ""}`}
                />
              </div>
            </div>
          ) : activeTab === "history" ? (
            /* Version History & Audit Trail Tab */
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-gray-900">Revision History & Change Audit</h4>
                  <p className="text-xs text-gray-500">
                    Track all revisions and earlier states of this Dispatch Note.
                  </p>
                </div>
              </div>

              {history.length === 0 ? (
                <div className="text-center py-12 bg-gray-50 rounded-xl border border-gray-200 text-gray-500">
                  <Clock className="w-8 h-8 mx-auto text-gray-400 mb-2" />
                  <p className="text-sm font-medium">No revision history recorded yet.</p>
                  <p className="text-xs text-gray-400">Edits to package dimensions and notes will be recorded here.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {history.map((h) => (
                    <div
                      key={h.id}
                      className="p-4 rounded-xl border border-gray-200 hover:border-red-200 bg-white hover:bg-red-50/20 transition-all shadow-sm flex items-start justify-between gap-4"
                    >
                      <div className="space-y-1.5 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-800">
                            {formatInvoiceRevisionLabel(
                              h.revisionNo || (h.version != null ? String(h.version) : "01")
                            )}
                          </span>
                          <span className="text-xs text-gray-500 font-medium flex items-center gap-1">
                            <Clock className="w-3 h-3 text-gray-400" />
                            {new Date(h.createdAt).toLocaleString("en-GB", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                          {h.updatedByName && (
                            <span className="text-xs text-gray-600 font-semibold flex items-center gap-1">
                              <User className="w-3 h-3 text-gray-400" />
                              {h.updatedByName}
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-gray-700 font-medium">
                          {h.summary || "Revision recorded"}
                        </p>

                        {h.boxDimensionsText && (
                          <p className="text-xs text-gray-500">
                            <strong className="text-gray-700">Dimensions:</strong> {h.boxDimensionsText}
                          </p>
                        )}
                        {h.notes && (
                          <p className="text-xs text-gray-500 line-clamp-2">
                            <strong className="text-gray-700">Notes:</strong> {h.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handlePreviewPdf(h.version)}
                          className="px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:text-red-700 bg-gray-100 hover:bg-red-50 rounded-lg transition-colors flex items-center gap-1"
                        >
                          <FileText className="w-3.5 h-3.5" /> Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf(h.version)}
                          className="px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:text-white bg-red-50 hover:bg-red-700 rounded-lg transition-colors flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" /> Download
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* Details & Editable Form Tab */
            <div className="space-y-6">
              {/* Order Info Summary Card */}
              <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                  <div>
                    <span className="text-gray-500 font-medium block">Customer</span>
                    <span className="font-bold text-gray-900 text-sm">{data?.customerName || "—"}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 font-medium block">Customer PO</span>
                    <span className="font-semibold text-gray-800">{data?.customerPo || "N/A"}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 font-medium block">Sales Order & Date</span>
                    <span className="font-semibold text-gray-800">
                      {data?.salesOrderNumber || salesOrderNumber || "—"} · {new Date().toLocaleDateString("en-GB")}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-500 font-medium flex items-center gap-1 mb-1">
                      Rev
                      <Pencil className="w-3 h-3 text-gray-400" />
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={revisionDraft}
                        onChange={(e) => setRevisionDraft(e.target.value)}
                        onBlur={() =>
                          setRevisionDraft(normalizeInvoiceRevisionInput(revisionDraft))
                        }
                        placeholder="01"
                        maxLength={16}
                        className={`w-full max-w-[7rem] text-sm font-semibold px-2.5 py-1.5 border rounded-lg outline-none focus:ring-2 ${
                          revisionReuseBlocked
                            ? "border-red-400 bg-red-50 text-red-900 focus:ring-red-500"
                            : "border-gray-300 bg-white text-gray-900 focus:ring-red-500 focus:border-red-500"
                        }`}
                        aria-label="Document revision"
                      />
                      <span className="text-[11px] text-gray-500 whitespace-nowrap">
                        PDF: {formatInvoiceRevisionLabel(revisionDraft)}
                      </span>
                    </div>
                    {revisionReuseBlocked ? (
                      <p className="text-[11px] text-red-600 font-semibold mt-1">
                        Rev {normalizedDraftRev} was already used. Choose a new number.
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-gray-200">
                  <span className="text-gray-500 font-medium block text-xs">Shipping Address</span>
                  <span className="font-medium text-gray-800 text-xs block uppercase">
                    {data?.shippingAddress || "No shipping address specified"}
                  </span>
                </div>
              </div>

              {/* Line Items Table */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                    Dispatched Items ({data?.items?.length || 0})
                  </h4>
                  <span className="text-[11px] text-gray-500">Auto-populated from Sales Order</span>
                </div>

                <div className="border border-gray-200 rounded-xl overflow-x-auto shadow-sm">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-gray-100 text-gray-700 font-bold border-b border-gray-200">
                      <tr>
                        <th className="py-2.5 px-3 w-10 text-center">#</th>
                        <th className="py-2.5 px-3">Product</th>
                        <th className="py-2.5 px-3 w-20 text-center">PO Line</th>
                        <th className="py-2.5 px-3 w-24 text-center">Batch Ref</th>
                        <th className="py-2.5 px-3 w-16 text-center">Qty</th>
                        <th className="py-2.5 px-3 w-16 text-center">Unit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {(data?.items || []).map((it, idx) => (
                        <tr key={idx} className="hover:bg-gray-50/80 transition-colors">
                          <td className="py-2.5 px-3 text-center font-bold text-gray-600">{it.itemNumber || idx + 1}</td>
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-gray-900">{it.productCode}</div>
                            {it.description && <div className="text-[11px] text-gray-500">{it.description}</div>}
                          </td>
                          <td className="py-2.5 px-3 text-center text-gray-600">{String(it.poLine || "N/A")}</td>
                          <td className="py-2.5 px-3 text-center text-gray-600">{String(it.batchRef || "N/A")}</td>
                          <td className="py-2.5 px-3 text-center font-bold text-gray-900">{it.quantity}</td>
                          <td className="py-2.5 px-3 text-center text-gray-600">{it.unit || "Pcs"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Editable Section: Package Dimensions & Custom Notes */}
              <div className="bg-red-50/30 rounded-xl p-5 border border-red-100 space-y-4">
                <div>
                  <h4 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-red-700" />
                    Package Dimensions & Dispatch Notes
                  </h4>
                  <p className="text-xs text-gray-500">
                    Enter package size in centimetres (cm) and weight for the formal dispatch document.
                  </p>
                </div>

                {/* Dimension Inputs */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Length</label>
                    <div className="relative">
                      <input
                        type="text"
                        placeholder="e.g. 30"
                        value={length}
                        onChange={(e) => handleDimensionChange(e.target.value, width, height, weight)}
                        className="w-full text-xs pl-3 pr-10 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500 outline-none"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-500 pointer-events-none">
                        cm
                      </span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Width</label>
                    <div className="relative">
                      <input
                        type="text"
                        placeholder="e.g. 30"
                        value={width}
                        onChange={(e) => handleDimensionChange(length, e.target.value, height, weight)}
                        className="w-full text-xs pl-3 pr-10 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500 outline-none"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-500 pointer-events-none">
                        cm
                      </span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Height</label>
                    <div className="relative">
                      <input
                        type="text"
                        placeholder="e.g. 30"
                        value={height}
                        onChange={(e) => handleDimensionChange(length, width, e.target.value, weight)}
                        className="w-full text-xs pl-3 pr-10 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500 outline-none"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-500 pointer-events-none">
                        cm
                      </span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Weight</label>
                    <div className="relative">
                      <input
                        type="text"
                        placeholder="e.g. 13.5"
                        value={weight}
                        onChange={(e) => handleDimensionChange(length, width, height, e.target.value)}
                        className="w-full text-xs pl-3 pr-10 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500 outline-none"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-500 pointer-events-none">
                        kgs
                      </span>
                    </div>
                  </div>
                </div>

                {/* Formatted Box Dimensions preview/override */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Document Dimensions Line (as printed on PDF)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 30 × 30 × 30 cm (weight approx. 13.5 kgs)"
                    value={boxDimensionsText}
                    onChange={(e) => setBoxDimensionsText(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-gray-300 rounded-lg font-medium text-red-700 bg-white focus:ring-2 focus:ring-red-500 focus:border-red-500 outline-none"
                  />
                  <span className="text-[11px] text-gray-500 mt-1 block">
                    Rendered in red text under products table: <span className="font-semibold text-red-700">Box Dimensions: {boxDimensionsText || "30 × 30 × 30 cm (weight approx. 13.5 kgs)"}</span>
                  </span>
                </div>

                {/* Custom Notes */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Custom Delivery Notes / Comments (optional)
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Add special packaging notes, carrier handling instructions, or tracking refs..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500 outline-none resize-none"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
        <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-gray-700 hover:text-gray-900 bg-white border border-gray-300 hover:bg-gray-50 rounded-xl transition-colors shadow-sm"
            >
              Close
            </button>
            <button
              type="button"
              disabled={saving || revisionReuseBlocked}
              onClick={() => handleSave(true)}
              className="px-4 py-2 text-xs font-semibold text-gray-700 hover:text-red-700 bg-white border border-gray-300 hover:border-red-300 rounded-xl transition-all shadow-sm flex items-center gap-1.5 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save Draft
            </button>
          </div>

          <div className="flex items-center gap-2">
            {activeTab !== "preview" ? (
              <button
                type="button"
                disabled={generatingPdf || saving || revisionReuseBlocked}
                onClick={() => handlePreviewPdf()}
                className="px-4 py-2 text-xs font-semibold text-gray-700 hover:text-gray-900 bg-white border border-gray-300 hover:bg-gray-100 rounded-xl transition-colors shadow-sm flex items-center gap-1.5 disabled:opacity-50"
              >
                {generatingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
                Preview PDF
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab("details")}
                className="px-4 py-2 text-xs font-semibold text-gray-700 hover:text-gray-900 bg-white border border-gray-300 hover:bg-gray-100 rounded-xl transition-colors shadow-sm flex items-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5" />
                Edit Details
              </button>
            )}
            <button
              type="button"
              disabled={generatingPdf || saving || (activeTab !== "preview" && revisionReuseBlocked)}
              onClick={() => handleDownloadPdf(activeTab === "preview" ? previewVersion : undefined)}
              className="px-5 py-2 text-xs font-bold text-white bg-gradient-to-r from-red-700 to-rose-700 hover:from-red-800 hover:to-rose-800 rounded-xl transition-all shadow-md flex items-center gap-2 disabled:opacity-50"
            >
              {generatingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              {activeTab === "preview" ? "Download PDF" : "Generate & Download PDF"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
