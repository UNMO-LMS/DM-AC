import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { CloudDownload, Eye, Link2, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { DataTable, type ColumnDef } from "../../components/ui/DataTable";
import { XeroLinkedBadge } from "../../components/ui/XeroLinkedBadge";
import { invoiceService } from "../../api/invoiceService";
import { runFetchAllXeroInvoices } from "../../lib/xeroFetchAll";
import type { Invoice } from "../../types/invoice.types";
import { InvoicePreviewModal } from "./InvoicePreviewModal";
import { ConnectInvoiceToSalesOrderModal } from "./ConnectInvoiceToSalesOrderModal";

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";

export const InvoiceDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const soFilter = searchParams.get("sales_order_id");
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState("all");
  const [activeSort, setActiveSort] = useState("recent");
  const [syncingXero, setSyncingXero] = useState(false);
  const [fetchingXero, setFetchingXero] = useState(false);
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [previewNumber, setPreviewNumber] = useState<string | null>(null);
  const [connectTarget, setConnectTarget] = useState<Invoice | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await invoiceService.list({
        sales_order_id: soFilter ? Number(soFilter) : undefined,
      });
      setInvoices(rows);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to load invoices");
    } finally {
      setLoading(false);
    }
  }, [soFilter]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  const columns: ColumnDef<Invoice>[] = useMemo(
    () => [
      {
        header: "Invoice",
        className: "w-[160px]",
        cell: (inv) => (
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-semibold text-[#A00000] truncate">{inv.invoice_number}</span>
            {inv.xero_linked ? <XeroLinkedBadge className="shrink-0" /> : null}
          </div>
        ),
      },
      {
        header: "Customer",
        cell: (inv) => <span className="text-gray-800 truncate">{inv.customer_name || "—"}</span>,
      },
      {
        header: "Sales Order",
        className: "w-[140px]",
        cell: (inv) =>
          inv.sales_order_id ? (
            <button
              type="button"
              className="text-sm font-semibold text-[#A00000] hover:underline"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/sales-orders/edit/${inv.sales_order_id}`);
              }}
            >
              {inv.sales_order_number || `SO-${inv.sales_order_id}`}
            </button>
          ) : (
            <span className="text-amber-700 text-sm font-medium">Unlinked</span>
          ),
      },
      {
        header: "Xero",
        className: "w-[100px]",
        cell: (inv) =>
          inv.xero_linked ? (
            <XeroLinkedBadge />
          ) : (
            <span className="text-[11px] font-medium text-amber-700">Not in Xero</span>
          ),
      },
      {
        header: "Issue",
        className: "w-[110px]",
        cell: (inv) => <span className="text-gray-600">{fmtDate(inv.issue_date)}</span>,
      },
      {
        header: "Total",
        className: "w-[110px] whitespace-nowrap",
        cell: (inv) => (
          <span className="font-semibold text-gray-900">
            £{Number(inv.total_amount || 0).toLocaleString("en-GB", { minimumFractionDigits: 0 })}
          </span>
        ),
      },
      {
        header: "Paid",
        className: "w-[110px]",
        cell: (inv) => (
          <span className="text-gray-600">
            {inv.xero_payment_date
              ? fmtDate(inv.xero_payment_date)
              : Number(inv.amount_paid) > 0
                ? "Yes"
                : "—"}
          </span>
        ),
      },
      {
        header: "Status",
        className: "w-[100px]",
        cell: (inv) => <span className="text-gray-700 capitalize">{inv.status || "—"}</span>,
      },
      {
        header: "Action",
        className: "w-[200px]",
        cell: (inv) => (
          <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              title="Preview"
              onClick={() => {
                setPreviewNumber(inv.invoice_number);
                setPreviewId(inv.id);
              }}
              className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
            >
              <Eye className="w-4 h-4" />
            </button>
            {!inv.sales_order_id ? (
              <button
                type="button"
                title="Connect to Sales Order"
                onClick={() => setConnectTarget(inv)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-amber-300 bg-amber-50 text-[11px] font-bold text-amber-900 hover:bg-amber-100 shadow-sm"
              >
                <Link2 className="w-3.5 h-3.5" />
                Connect / Create SO
              </button>
            ) : null}
          </div>
        ),
      },
    ],
    [navigate]
  );

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-full p-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="p-4 sm:p-6 md:p-8 w-full min-w-0 max-w-[1600px] mx-auto">
        <DataTable
          title="Invoices"
          description={
            soFilter
              ? `Invoices for sales order #${soFilter}`
              : "AmpraCore invoices linked to sales orders and Xero"
          }
          data={invoices}
          columns={columns}
          headerActions={
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={syncingXero || fetchingXero}
                onClick={async () => {
                  setSyncingXero(true);
                  const toastId = toast.loading("Running Xero invoice sync…");
                  try {
                    const result = await invoiceService.syncXeroNow(false);
                    if (!result?.ok && result?.error) {
                      toast.error(result.error, { id: toastId });
                      return;
                    }
                    toast.success(
                      `Invoice sync: ${result.synced ?? 0} synced of ${result.listed ?? 0} listed${
                        result.errors ? `, ${result.errors} errors` : ""
                      }`,
                      { id: toastId }
                    );
                    refetch();
                  } catch (err: any) {
                    toast.error(err?.response?.data?.error || err?.message || "Sync failed", {
                      id: toastId,
                    });
                  } finally {
                    setSyncingXero(false);
                  }
                }}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-full border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                title="Pull ACCREC invoices from Xero into AmpraCore"
              >
                <RefreshCw className={`w-4 h-4 ${syncingXero ? "animate-spin" : ""}`} />
                {syncingXero ? "Syncing…" : "Sync Now"}
              </button>
              <button
                type="button"
                disabled={fetchingXero || syncingXero}
                onClick={async () => {
                  setFetchingXero(true);
                  const toastId = toast.loading("Fetching invoices from Xero…");
                  try {
                        const result = await runFetchAllXeroInvoices();
                        toast.success(
                          `Xero invoices: ${result.imported} imported, ${result.linked} linked to SO, ${result.skipped} skipped, ${result.errors} errors`,
                          { id: toastId }
                        );
                    refetch();
                  } catch (err: any) {
                    toast.error(err?.response?.data?.error || err?.message || "Fetch All failed", {
                      id: toastId,
                    });
                  } finally {
                    setFetchingXero(false);
                  }
                }}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-full border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                <CloudDownload className="w-4 h-4" />
                {fetchingXero ? "Fetching…" : "Fetch All Invoices"}
              </button>
            </div>
          }
          searchPlaceholder="Search invoices…"
          searchPredicate={(inv, term) => {
            const s = term.toLowerCase();
            return (
              (inv.invoice_number?.toLowerCase().includes(s) ?? false) ||
              (inv.customer_name?.toLowerCase().includes(s) ?? false) ||
              (inv.sales_order_number?.toLowerCase().includes(s) ?? false) ||
              (inv.xero_invoice_number?.toLowerCase().includes(s) ?? false)
            );
          }}
          filterOptions={[
            { label: "All Statuses", value: "all" },
            { label: "Paid", value: "paid" },
            { label: "Sent", value: "sent" },
            { label: "Draft", value: "draft" },
            { label: "Overdue", value: "overdue" },
            { label: "Cancelled", value: "cancelled" },
            { label: "Linked to SO", value: "linked" },
            { label: "Unlinked", value: "unlinked" },
            { label: "In Xero", value: "xero" },
          ]}
          activeFilter={activeFilter}
          onFilterChange={setActiveFilter}
          filterPredicate={(inv, f) => {
            if (!f || f === "all") return true;
            if (f === "linked") return Boolean(inv.sales_order_id);
            if (f === "unlinked") return !inv.sales_order_id;
            if (f === "xero") return Boolean(inv.xero_linked);
            const st = (inv.status || "").toLowerCase();
            return st === f || st.includes(f);
          }}
          sortOptions={[
            { label: "Most Recent", value: "recent" },
            { label: "Oldest", value: "oldest" },
            { label: "Value High → Low", value: "high_low" },
          ]}
          activeSort={activeSort}
          onSortChange={setActiveSort}
          sortPredicate={(a, b, sortValue) => {
            if (sortValue === "recent")
              return new Date(b.created_at || b.issue_date || 0).getTime() - new Date(a.created_at || a.issue_date || 0).getTime();
            if (sortValue === "oldest")
              return new Date(a.created_at || a.issue_date || 0).getTime() - new Date(b.created_at || b.issue_date || 0).getTime();
            if (sortValue === "high_low") return (Number(b.total_amount) || 0) - (Number(a.total_amount) || 0);
            return 0;
          }}
          onRowClick={(inv) => {
            setPreviewNumber(inv.invoice_number);
            setPreviewId(inv.id);
          }}
        />
      </div>

      {previewId != null && (
        <InvoicePreviewModal
          invoiceId={previewId}
          invoiceNumber={previewNumber}
          onClose={() => setPreviewId(null)}
        />
      )}

      {connectTarget && (
        <ConnectInvoiceToSalesOrderModal
          invoiceId={connectTarget.id}
          invoiceNumber={connectTarget.invoice_number}
          onClose={() => setConnectTarget(null)}
          onConnected={() => refetch()}
        />
      )}
    </DashboardLayout>
  );
};
