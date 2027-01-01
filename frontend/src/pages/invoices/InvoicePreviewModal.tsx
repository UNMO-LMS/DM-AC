import React, { useCallback, useEffect, useState } from "react";
import { CloudUpload, Download, RefreshCw, X } from "lucide-react";
import toast from "react-hot-toast";
import { invoiceService } from "../../api/invoiceService";
import { sendInvoiceToXeroWithCustomerPrompt } from "../../lib/salesOrderInvoiceActions";
import { formatInvoiceRevisionLabel } from "../../lib/invoiceRevision";
import { XeroLinkedBadge } from "../../components/ui/XeroLinkedBadge";
import { DocumentWorkflowTagsPanel } from "../../components/shared/DocumentWorkflowTagsPanel";
import { WorkflowPageTagsBanner } from "../../components/shared/WorkflowPageTagsBanner";

interface Props {
  invoiceId: number;
  invoiceNumber?: string | null;
  onClose: () => void;
  onXeroSent?: () => void;
}

export const InvoicePreviewModal: React.FC<Props> = ({
  invoiceId,
  invoiceNumber,
  onClose,
  onXeroSent,
}) => {
  const [loadingPdf, setLoadingPdf] = useState(true);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [sendingXero, setSendingXero] = useState(false);
  const [xeroLinked, setXeroLinked] = useState(false);
  const [displayNumber, setDisplayNumber] = useState(invoiceNumber || null);
  const [revisionLabel, setRevisionLabel] = useState<string | null>(null);

  const loadPreview = useCallback(
    async (opts?: { refresh?: boolean }) => {
      setLoadingPdf(true);
      try {
        const [detail, blob] = await Promise.all([
          invoiceService.getById(invoiceId),
          invoiceService.fetchPdfBlob(invoiceId, { cacheBust: Boolean(opts?.refresh) }),
        ]);
        setXeroLinked(Boolean(detail.xero_linked || detail.xero_invoice_id));
        setDisplayNumber(detail.invoice_number || invoiceNumber || null);
        setRevisionLabel(formatInvoiceRevisionLabel(detail.revision_no || "01"));
        setPdfUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(blob);
        });
      } catch (err: any) {
        toast.error(err?.response?.data?.error || err?.message || "Failed to load invoice.");
      } finally {
        setLoadingPdf(false);
      }
    },
    [invoiceId, invoiceNumber]
  );

  useEffect(() => {
    void loadPreview();
    return () => {
      setPdfUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, [loadPreview]);

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const base = displayNumber ? `Invoice-${displayNumber}` : `Invoice-${invoiceId}`;
      const revSuffix = revisionLabel ? `_${revisionLabel.replace(/\s+/g, "")}` : "";
      await invoiceService.downloadPdf(invoiceId, `${base}${revSuffix}.pdf`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to download PDF.");
    } finally {
      setDownloading(false);
    }
  };

  const handleSendToXero = async () => {
    if (sendingXero || xeroLinked) return;
    setSendingXero(true);
    const toastId = toast.loading("Sending invoice to Xero…");
    try {
      const result = await sendInvoiceToXeroWithCustomerPrompt(invoiceId);
      if (!result.ok) {
        toast.error(result.error || "Failed to send to Xero", { id: toastId });
        return;
      }
      setXeroLinked(true);
      toast.success("Invoice created in Xero", { id: toastId });
      onXeroSent?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to send to Xero", {
        id: toastId,
      });
    } finally {
      setSendingXero(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-[#F8FAFC] rounded-3xl shadow-2xl w-full max-w-6xl max-h-[96vh] h-[92vh] overflow-hidden flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-4 border-b border-gray-200 bg-white shrink-0">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold text-gray-900">
                Invoice{displayNumber ? ` ${displayNumber}` : ""}
              </h2>
              {revisionLabel ? (
                <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 border border-gray-200">
                  {revisionLabel}
                </span>
              ) : null}
              {xeroLinked ? <XeroLinkedBadge label="In Xero" /> : null}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Revision and shipment signature follow the linked dispatch note and are printed on the
              PDF. Use Refresh PDF after template or layout changes—no need to create a new invoice.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 max-w-full">
            {!xeroLinked && (
              <button
                type="button"
                onClick={handleSendToXero}
                disabled={loadingPdf || sendingXero}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#9E0000] text-white text-sm font-semibold hover:bg-[#850000] transition-colors disabled:opacity-50 cursor-pointer"
              >
                <CloudUpload className="w-4 h-4" />
                {sendingXero ? "Sending…" : "Send to Xero"}
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadPreview({ refresh: true })}
              disabled={loadingPdf}
              title="Regenerate preview from current data (no new invoice)"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-200 bg-white text-sm font-semibold text-gray-700 hover:border-[#9E0000]/40 hover:text-[#9E0000] hover:bg-[#FEF2F2]/40 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loadingPdf ? "animate-spin" : ""}`} />
              Refresh PDF
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={!pdfUrl || loadingPdf || downloading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-200 bg-white text-sm font-semibold text-gray-700 hover:border-[#9E0000]/40 hover:text-[#9E0000] hover:bg-[#FEF2F2]/40 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {downloading ? "Downloading…" : "Download"}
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

        <div className="px-5 pt-3 bg-[#F8FAFC] shrink-0">
          <WorkflowPageTagsBanner entityType="sales_invoice" />
          <DocumentWorkflowTagsPanel entityType="sales_invoice" entityId={invoiceId} />
        </div>

        <div className="flex-1 min-h-0 bg-gray-100 p-2">
          {loadingPdf ? (
            <div
              className="h-full w-full p-6 bg-gray-100 flex justify-center overflow-hidden"
              role="status"
              aria-label="Loading invoice PDF"
            >
              <div className="w-full max-w-3xl bg-white rounded-xl border border-gray-200 p-6 sm:p-8 flex flex-col gap-5 shadow-xs">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-2">
                    <div className="ui-shimmer h-7 w-40 rounded-md" />
                    <div className="ui-shimmer h-3.5 w-52 rounded" />
                  </div>
                  <div className="ui-shimmer h-12 w-28 rounded-lg" />
                </div>
                <div className="space-y-2.5 pt-2 border-t border-gray-100">
                  <div className="ui-shimmer h-9 w-full rounded-md" />
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div key={i} className="ui-shimmer h-8 w-full rounded-md" />
                  ))}
                </div>
                <div className="mt-auto flex justify-end pt-4 border-t border-gray-100">
                  <div className="w-52 space-y-2">
                    <div className="ui-shimmer h-4 w-full rounded" />
                    <div className="ui-shimmer h-6 w-full rounded-md" />
                  </div>
                </div>
              </div>
            </div>
          ) : !pdfUrl ? (
            <div className="flex items-center justify-center h-full min-h-[60vh] text-sm text-gray-500">
              PDF preview not available.
            </div>
          ) : (
            <iframe
              title="Invoice PDF"
              src={`${pdfUrl}#toolbar=0&navpanes=0&scrollbar=1&view=Fit`}
              className="w-full h-full border-0 bg-white rounded-xl shadow-inner"
            />
          )}
        </div>
      </div>
    </div>
  );
};
