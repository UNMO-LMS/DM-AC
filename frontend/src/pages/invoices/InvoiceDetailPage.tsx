import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CloudUpload, Download, Link2, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
import { DocumentWorkflowTagsPanel } from "../../components/shared/DocumentWorkflowTagsPanel";
import { WorkflowPageTagsBanner } from "../../components/shared/WorkflowPageTagsBanner";
import { XeroLinkedBadge } from "../../components/ui/XeroLinkedBadge";
import { invoiceService } from "../../api/invoiceService";
import { sendInvoiceToXeroWithCustomerPrompt } from "../../lib/salesOrderInvoiceActions";
import { formatInvoiceRevisionLabel } from "../../lib/invoiceRevision";
import type { Invoice } from "../../types/invoice.types";
import { ConnectInvoiceToSalesOrderModal } from "./ConnectInvoiceToSalesOrderModal";

const STATUS_STYLE: Record<string, { bg: string; text: string; dot: string }> = {
  paid: { bg: "#DCFCE7", text: "#15803D", dot: "#16A34A" },
  sent: { bg: "#EFF6FF", text: "#2563EB", dot: "#3B82F6" },
  authorised: { bg: "#EFF6FF", text: "#2563EB", dot: "#3B82F6" },
  draft: { bg: "#F3E8FF", text: "#9333EA", dot: "#A855F7" },
  overdue: { bg: "#FEE2E2", text: "#DC2626", dot: "#EF4444" },
  cancelled: { bg: "#F3F4F6", text: "#4B5563", dot: "#9CA3AF" },
  voided: { bg: "#F3F4F6", text: "#4B5563", dot: "#9CA3AF" },
};

const fmtDate = (d?: string | null) => {
  if (!d || !String(d).trim()) return "—";
  const normalized = String(d).trim().split("T")[0];
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(normalized)
    ? new Date(`${normalized}T12:00:00`)
    : new Date(d);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const fmtAmount = (val?: number | string | null) => {
  const n = Number(val || 0);
  return `£${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const formatStatusLabel = (raw?: string | null) => {
  const s = String(raw || "Draft").trim().replace(/_/g, " ");
  return s
    .split(/\s+/)
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : ""))
    .join(" ");
};

export const InvoiceDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const invoiceId = Number(id);
  const validId = Number.isFinite(invoiceId) && invoiceId > 0;

  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loadingPdf, setLoadingPdf] = useState(true);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [sendingXero, setSendingXero] = useState(false);
  const [showConnectModal, setShowConnectModal] = useState(false);

  const loadInvoice = useCallback(
    async (opts?: { refresh?: boolean }) => {
      if (!validId) {
        setLoadingPdf(false);
        return;
      }
      setLoadingPdf(true);
      try {
        const [detail, blob] = await Promise.all([
          invoiceService.getById(invoiceId),
          invoiceService.fetchPdfBlob(invoiceId, { cacheBust: Boolean(opts?.refresh) }),
        ]);
        setInvoice(detail);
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
    [invoiceId, validId]
  );

  useEffect(() => {
    void loadInvoice();
    return () => {
      setPdfUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, [loadInvoice]);

  const xeroLinked = Boolean(invoice?.xero_linked || invoice?.xero_invoice_id);
  const displayNumber = invoice?.invoice_number || (validId ? `#${invoiceId}` : "");
  const revisionLabel = invoice ? formatInvoiceRevisionLabel(invoice.revision_no || "01") : null;
  const statusKey = (invoice?.status || "draft").toLowerCase();
  const statusStyle = STATUS_STYLE[statusKey] ?? STATUS_STYLE.draft;

  const handleDownload = async () => {
    if (downloading || !validId) return;
    setDownloading(true);
    try {
      const base = invoice?.invoice_number ? `Invoice-${invoice.invoice_number}` : `Invoice-${invoiceId}`;
      const revSuffix = revisionLabel ? `_${revisionLabel.replace(/\s+/g, "")}` : "";
      await invoiceService.downloadPdf(invoiceId, `${base}${revSuffix}.pdf`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to download PDF.");
    } finally {
      setDownloading(false);
    }
  };

  const handleSendToXero = async () => {
    if (sendingXero || xeroLinked || !validId) return;
    setSendingXero(true);
    const toastId = toast.loading("Sending invoice to Xero…");
    try {
      const result = await sendInvoiceToXeroWithCustomerPrompt(invoiceId);
      if (!result.ok) {
        toast.error(result.error || "Failed to send to Xero", { id: toastId });
        return;
      }
      setInvoice((prev) => (prev ? { ...prev, xero_linked: true } : prev));
      toast.success("Invoice created in Xero", { id: toastId });
      void loadInvoice();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to send to Xero", {
        id: toastId,
      });
    } finally {
      setSendingXero(false);
    }
  };

  if (!validId) {
    return (
      <DashboardLayout hideHeader>
        <div className="w-full px-4 sm:px-6 py-10">
          <div className="max-w-lg mx-auto bg-white border border-gray-200 rounded-2xl p-6 text-center shadow-sm">
            <h1 className="text-lg font-bold text-gray-900">Invalid invoice</h1>
            <p className="text-sm text-gray-500 mt-1">The requested invoice ID is not valid.</p>
            <Link
              to="/invoices"
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#9E0000] hover:bg-[#850000] text-white text-sm font-semibold transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Invoices
            </Link>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout hideHeader>
      <TagGatedSection entityType="sales_invoice" sectionKey="invoice_information">
        <div className="w-full px-3 sm:px-6 pt-3 pb-6 sm:pt-4 flex flex-col gap-4 max-w-full">
          {/* Header */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-[#e2e8f0]">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-[22px] sm:text-[24px] font-bold text-[#111827] tracking-tight leading-tight m-0">
                  Invoice {displayNumber}
                </h1>
                {revisionLabel ? (
                  <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 border border-gray-200">
                    {revisionLabel}
                  </span>
                ) : null}
                {invoice ? (
                  <span
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold"
                    style={{ background: statusStyle.bg, color: statusStyle.text }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full mr-1.5 shrink-0"
                      style={{ background: statusStyle.dot }}
                    />
                    {formatStatusLabel(invoice.status)}
                  </span>
                ) : null}
                {xeroLinked ? <XeroLinkedBadge label="In Xero" /> : null}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
                <Link
                  to="/invoices"
                  className="inline-flex items-center gap-1 font-semibold text-[#9E0000] hover:underline"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  All invoices
                </Link>
                <span aria-hidden className="text-gray-300">
                  ·
                </span>
                <span>
                  Revision and shipment signature follow the linked dispatch note and are printed on
                  the PDF.
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {invoice && !invoice.sales_order_id ? (
                <button
                  type="button"
                  onClick={() => setShowConnectModal(true)}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#9E0000]/30 bg-[#FEF2F2] text-[13px] font-semibold text-[#9E0000] hover:bg-[#FEE2E2] transition-colors cursor-pointer"
                >
                  <Link2 className="w-4 h-4" />
                  Connect / Create SO
                </button>
              ) : null}
              {!xeroLinked ? (
                <button
                  type="button"
                  onClick={handleSendToXero}
                  disabled={loadingPdf || sendingXero}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#9E0000] hover:bg-[#850000] text-white text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <CloudUpload className="w-4 h-4" />
                  {sendingXero ? "Sending…" : "Send to Xero"}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void loadInvoice({ refresh: true })}
                disabled={loadingPdf}
                title="Regenerate preview from current data (no new invoice)"
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-gray-200 bg-white text-[13px] font-semibold text-gray-700 hover:border-[#9E0000]/40 hover:text-[#9E0000] hover:bg-[#FEF2F2]/40 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${loadingPdf ? "animate-spin" : ""}`} />
                Refresh PDF
              </button>
              <button
                type="button"
                onClick={handleDownload}
                disabled={!pdfUrl || loadingPdf || downloading}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-gray-200 bg-white text-[13px] font-semibold text-gray-700 hover:border-[#9E0000]/40 hover:text-[#9E0000] hover:bg-[#FEF2F2]/40 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                {downloading ? "Downloading…" : "Download"}
              </button>
            </div>
          </div>

          {/* Summary metadata row */}
          {invoice ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="bg-white border border-gray-200 rounded-xl px-3.5 py-2.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-wide text-gray-500 m-0">
                  Customer
                </p>
                <p className="text-[13px] font-semibold text-gray-900 truncate m-0 mt-0.5">
                  {invoice.customer_name || "—"}
                </p>
              </div>
              <div className="bg-white border border-gray-200 rounded-xl px-3.5 py-2.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-wide text-gray-500 m-0">
                  Sales Order
                </p>
                {invoice.sales_order_id ? (
                  <button
                    type="button"
                    onClick={() => navigate(`/sales-orders/edit/${invoice.sales_order_id}`)}
                    className="text-[13px] font-semibold text-[#9E0000] hover:underline cursor-pointer m-0 mt-0.5 truncate block max-w-full"
                  >
                    {invoice.sales_order_number || `SO-${invoice.sales_order_id}`}
                  </button>
                ) : (
                  <p className="text-[13px] font-semibold text-[#9E0000] m-0 mt-0.5">Unlinked</p>
                )}
              </div>
              <div className="bg-white border border-gray-200 rounded-xl px-3.5 py-2.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-wide text-gray-500 m-0">
                  Issue Date
                </p>
                <p className="text-[13px] font-semibold text-gray-900 m-0 mt-0.5">
                  {fmtDate(invoice.issue_date)}
                </p>
              </div>
              <div className="bg-white border border-gray-200 rounded-xl px-3.5 py-2.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-wide text-gray-500 m-0">
                  Due Date
                </p>
                <p className="text-[13px] font-semibold text-gray-900 m-0 mt-0.5">
                  {fmtDate(invoice.due_date)}
                </p>
              </div>
              <div className="bg-white border border-gray-200 rounded-xl px-3.5 py-2.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-wide text-gray-500 m-0">
                  Total Amount
                </p>
                <p className="text-[13px] font-bold text-gray-900 tabular-nums m-0 mt-0.5">
                  {fmtAmount(invoice.total_amount)}
                </p>
              </div>
              <div className="bg-white border border-gray-200 rounded-xl px-3.5 py-2.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-wide text-gray-500 m-0">
                  Paid
                </p>
                <p className="text-[13px] font-semibold text-gray-900 m-0 mt-0.5">
                  {invoice.xero_payment_date
                    ? fmtDate(invoice.xero_payment_date)
                    : Number(invoice.amount_paid) > 0
                      ? fmtAmount(invoice.amount_paid)
                      : "—"}
                </p>
              </div>
            </div>
          ) : loadingPdf ? (
            <div
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"
              role="status"
              aria-label="Loading invoice details"
            >
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="bg-white border border-gray-200 rounded-xl px-3.5 py-2.5 space-y-1.5"
                >
                  <div className="ui-shimmer h-3 w-16 rounded" />
                  <div className="ui-shimmer h-4 w-24 rounded" />
                </div>
              ))}
            </div>
          ) : null}

          <div className="space-y-2">
            <WorkflowPageTagsBanner entityType="sales_invoice" />
            <DocumentWorkflowTagsPanel entityType="sales_invoice" entityId={invoiceId} />
          </div>

          {/* PDF Viewer */}
          <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm h-[calc(100vh-280px)] min-h-[600px]">
            {loadingPdf ? (
              <div
                className="h-full w-full p-6 sm:p-10 bg-gray-50 flex justify-center overflow-hidden"
                role="status"
                aria-label="Loading invoice PDF"
              >
                <div className="w-full max-w-3xl bg-white rounded-xl border border-gray-200 p-6 sm:p-8 flex flex-col gap-5 shadow-xs">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-2">
                      <div className="ui-shimmer h-7 w-40 rounded-md" />
                      <div className="ui-shimmer h-3.5 w-56 rounded" />
                      <div className="ui-shimmer h-3.5 w-44 rounded" />
                    </div>
                    <div className="ui-shimmer h-12 w-28 rounded-lg" />
                  </div>
                  <div className="grid grid-cols-2 gap-4 pt-2 border-t border-gray-100">
                    <div className="space-y-2">
                      <div className="ui-shimmer h-3 w-20 rounded" />
                      <div className="ui-shimmer h-4 w-44 rounded" />
                      <div className="ui-shimmer h-3.5 w-36 rounded" />
                    </div>
                    <div className="space-y-2">
                      <div className="ui-shimmer h-3 w-20 rounded" />
                      <div className="ui-shimmer h-4 w-32 rounded" />
                      <div className="ui-shimmer h-3.5 w-28 rounded" />
                    </div>
                  </div>
                  <div className="space-y-2.5 pt-2">
                    <div className="ui-shimmer h-9 w-full rounded-md" />
                    {[0, 1, 2, 3, 4].map((i) => (
                      <div key={i} className="ui-shimmer h-8 w-full rounded-md" />
                    ))}
                  </div>
                  <div className="mt-auto flex justify-end pt-4 border-t border-gray-100">
                    <div className="w-56 space-y-2">
                      <div className="ui-shimmer h-4 w-full rounded" />
                      <div className="ui-shimmer h-4 w-full rounded" />
                      <div className="ui-shimmer h-6 w-full rounded-md" />
                    </div>
                  </div>
                </div>
              </div>
            ) : !pdfUrl ? (
              <div className="flex items-center justify-center h-full text-sm text-gray-500">
                PDF preview not available.
              </div>
            ) : (
              <iframe
                title={`Invoice ${displayNumber} PDF`}
                src={`${pdfUrl}#toolbar=0&navpanes=0&scrollbar=1&view=Fit`}
                className="w-full h-full border-0 bg-white"
              />
            )}
          </div>
        </div>

        {showConnectModal && invoice ? (
          <ConnectInvoiceToSalesOrderModal
            invoiceId={invoice.id}
            invoiceNumber={invoice.invoice_number}
            onClose={() => setShowConnectModal(false)}
            onConnected={() => void loadInvoice()}
          />
        ) : null}
      </TagGatedSection>
    </DashboardLayout>
  );
};
