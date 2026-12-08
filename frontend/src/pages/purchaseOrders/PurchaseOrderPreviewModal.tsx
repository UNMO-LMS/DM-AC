import React, { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import toast from "react-hot-toast";
import { purchaseOrderService } from "../../api/purchaseOrderService";

interface Props {
  purchaseOrderId: number;
  poNumber?: string | null;
  onClose: () => void;
}

export const PurchaseOrderPreviewModal: React.FC<Props> = ({
  purchaseOrderId,
  poNumber,
  onClose,
}) => {
  const [loading, setLoading] = useState(true);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;

    (async () => {
      setLoading(true);
      try {
        const blob = await purchaseOrderService.fetchPdfBlob(purchaseOrderId);
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPdfUrl(objectUrl);
      } catch (err: any) {
        toast.error(err?.response?.data?.message || err?.message || "Failed to load PO PDF.");
        if (!cancelled) setPdfUrl(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [purchaseOrderId]);

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await purchaseOrderService.downloadPdf(
        purchaseOrderId,
        poNumber ? `PurchaseOrder-${poNumber}.pdf` : undefined
      );
    } catch (err: any) {
      toast.error(err?.message || "Failed to download PDF.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-[#F8FAFC] rounded-3xl shadow-2xl w-full max-w-5xl max-h-[92vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-gray-200 bg-white">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Purchase Order PDF</h2>
            <p className="text-xs text-gray-500 mt-0.5">Strategic Innovations document preview</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              disabled={!pdfUrl || loading || downloading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              {downloading ? "Downloading..." : "Download"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-10 h-10 rounded-full bg-white border border-gray-100 text-gray-400 hover:text-gray-700 flex items-center justify-center"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 bg-gray-100">
          {loading ? (
            <div className="flex justify-center items-center h-[70vh]">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
            </div>
          ) : !pdfUrl ? (
            <div className="flex items-center justify-center h-[70vh] text-sm text-gray-500">
              PDF preview not available.
            </div>
          ) : (
            <iframe title="Purchase Order PDF" src={`${pdfUrl}#toolbar=0&navpanes=0&scrollbar=1&zoom=page-width`} className="w-full h-[75vh] border-0 bg-white" />
          )}
        </div>
      </div>
    </div>
  );
};
