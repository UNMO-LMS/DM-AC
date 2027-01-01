import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { CloudDownload, ExternalLink, Link2, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
import {
  ManagementListShell,
  type ManagementStatusOption,
  type ManagementTableColumn,
} from "../../components/dashboard/ManagementListShell";
import type { ManagementKpiCardItem } from "../../components/dashboard/ManagementKpiCards";
import { XeroLinkedBadge } from "../../components/ui/XeroLinkedBadge";
import { invoiceService } from "../../api/invoiceService";
import { runFetchAllXeroInvoices } from "../../lib/xeroFetchAll";
import { calculateTrendData } from "../../lib/trendUtils";
import { exportToCsv } from "../../lib/exportCsv";
import { getAvatarColor, initialsOf } from "../../lib/tableConfig";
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

const STATUS_OPTIONS: ManagementStatusOption[] = [
  { label: "All Status", value: "all" },
  { label: "Paid", value: "paid" },
  { label: "Sent", value: "sent" },
  { label: "Draft", value: "draft" },
  { label: "Overdue", value: "overdue" },
  { label: "Cancelled", value: "cancelled" },
  { label: "Linked to SO", value: "linked" },
  { label: "Unlinked", value: "unlinked" },
  { label: "In Xero", value: "xero" },
];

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

const fmtK = (n: number) =>
  n >= 1000
    ? `£${(n / 1000).toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}k`
    : `£${Math.round(n).toLocaleString("en-GB")}`;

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

export const InvoiceDashboard: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const soFilter = searchParams.get("sales_order_id");
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState("all");
  const [syncingXero, setSyncingXero] = useState(false);
  const [fetchingXero, setFetchingXero] = useState(false);
  const [connectTarget, setConnectTarget] = useState<Invoice | null>(null);

  const openInvoiceInNewTab = useCallback((invoiceId: number) => {
    window.open(`/app/invoices/${invoiceId}`, "_blank", "noopener,noreferrer");
  }, []);

  const refetch = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await invoiceService.list({
        sales_order_id: soFilter ? Number(soFilter) : undefined,
      });
      setInvoices(rows);
    } catch (err: any) {
      toast.error(
        err?.response?.data?.error || err?.message || "Failed to load invoices"
      );
    } finally {
      setLoading(false);
    }
  }, [soFilter]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  useEffect(() => {
    if (location.pathname === "/invoices" || location.pathname === "/invoices/") {
      void refetch();
    }
  }, [location.pathname, refetch]);

  const sortedInvoices = useMemo(
    () =>
      [...invoices].sort(
        (a, b) =>
          new Date(b.created_at || b.issue_date || 0).getTime() -
          new Date(a.created_at || a.issue_date || 0).getTime()
      ),
    [invoices]
  );

  const searchPredicate = useCallback((inv: Invoice, term: string) => {
    const s = term.toLowerCase();
    return (
      (inv.invoice_number?.toLowerCase().includes(s) ?? false) ||
      (inv.customer_name?.toLowerCase().includes(s) ?? false) ||
      (inv.sales_order_number?.toLowerCase().includes(s) ?? false) ||
      (inv.xero_invoice_number?.toLowerCase().includes(s) ?? false)
    );
  }, []);

  const statusPredicate = useCallback((inv: Invoice, f: string) => {
    if (!f || f === "all") return true;
    if (f === "linked") return Boolean(inv.sales_order_id);
    if (f === "unlinked") return !inv.sales_order_id;
    if (f === "xero") return Boolean(inv.xero_linked);
    const st = (inv.status || "").toLowerCase();
    if (f === "sent") return st === "sent" || st === "authorised";
    return st === f || st.includes(f);
  }, []);

  if (loading) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex w-full flex-col gap-4 p-4 sm:p-6" role="status" aria-label="Loading invoices">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-2">
              <div className="ui-shimmer h-7 w-52 rounded-md" />
              <div className="ui-shimmer h-4 w-72 rounded-md" />
            </div>
            <div className="flex items-center gap-2">
              <div className="ui-shimmer h-9 w-28 rounded-lg" />
              <div className="ui-shimmer h-9 w-40 rounded-lg" />
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="ui-shimmer h-24 rounded-2xl" />
            ))}
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="ui-shimmer h-10 flex-1 rounded-lg" />
            <div className="ui-shimmer h-10 w-40 rounded-lg" />
          </div>
          <div className="space-y-2">
            <div className="ui-shimmer h-10 rounded-lg" />
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="ui-shimmer h-12 rounded-lg" />
            ))}
          </div>
        </div>
      </DashboardLayout>
    );
  }

  const paidRows = invoices.filter((i) => (i.status || "").toLowerCase() === "paid");
  const sentRows = invoices.filter((i) =>
    ["sent", "authorised"].includes((i.status || "").toLowerCase())
  );
  const overdueRows = invoices.filter((i) =>
    (i.status || "").toLowerCase().includes("overdue")
  );
  const unlinkedRows = invoices.filter((i) => !i.sales_order_id);

  const sumVal = (list: Invoice[]) =>
    list.reduce((acc, i) => acc + (Number(i.total_amount) || 0), 0);

  const allTrend = calculateTrendData(invoices, "issue_date");
  const paidTrend = calculateTrendData(
    invoices,
    "issue_date",
    undefined,
    (i) => (i.status || "").toLowerCase() === "paid"
  );
  const sentTrend = calculateTrendData(
    invoices,
    "issue_date",
    undefined,
    (i) => ["sent", "authorised"].includes((i.status || "").toLowerCase())
  );
  const overdueTrend = calculateTrendData(
    invoices,
    "issue_date",
    undefined,
    (i) => (i.status || "").toLowerCase().includes("overdue")
  );
  const unlinkedTrend = calculateTrendData(
    invoices,
    "issue_date",
    undefined,
    (i) => !i.sales_order_id
  );

  const kpiCards: ManagementKpiCardItem[] = [
    {
      id: "all",
      label: "All Invoices",
      count: invoices.length,
      amount: fmtK(sumVal(invoices)),
      changePercent: allTrend.percentage,
      sparklineData: allTrend.sparklineData,
      accentColor: "#9E0000",
      activeBackground: "linear-gradient(135deg, #A80000 0%, #8A0000 100%)",
    },
    {
      id: "paid",
      label: "Paid",
      count: paidRows.length,
      amount: fmtK(sumVal(paidRows)),
      changePercent: paidTrend.percentage,
      sparklineData: paidTrend.sparklineData,
      accentColor: "#15803D",
      activeBackground: "linear-gradient(135deg, #16A34A 0%, #15803D 100%)",
    },
    {
      id: "sent",
      label: "Sent / Authorised",
      count: sentRows.length,
      amount: fmtK(sumVal(sentRows)),
      changePercent: sentTrend.percentage,
      sparklineData: sentTrend.sparklineData,
      accentColor: "#2563EB",
      activeBackground: "linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)",
    },
    {
      id: "overdue",
      label: "Overdue",
      count: overdueRows.length,
      amount: fmtK(sumVal(overdueRows)),
      changePercent: overdueTrend.percentage,
      sparklineData: overdueTrend.sparklineData,
      accentColor: "#C81E1E",
      activeBackground: "linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)",
    },
    {
      id: "unlinked",
      label: "Unlinked to SO",
      count: unlinkedRows.length,
      amount: fmtK(sumVal(unlinkedRows)),
      changePercent: unlinkedTrend.percentage,
      sparklineData: unlinkedTrend.sparklineData,
      accentColor: "#C26D1F",
      activeBackground: "linear-gradient(135deg, #D97706 0%, #B45309 100%)",
    },
  ];

  const columns: ManagementTableColumn<Invoice>[] = [
    {
      header: "Invoice",
      className: "w-[175px] whitespace-nowrap",
      cell: (inv) => (
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-semibold text-[#9E0000] text-[13px] truncate">
            {inv.invoice_number}
          </span>
          {inv.xero_linked ? <XeroLinkedBadge className="shrink-0" /> : null}
        </div>
      ),
    },
    {
      header: "Customer",
      className: "min-w-[200px]",
      cell: (inv) => {
        const name = inv.customer_name || "—";
        return (
          <div className="flex items-center gap-2.5 min-w-0 max-w-[260px]">
            <span
              className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-[10.5px] tracking-tight"
              style={{ background: getAvatarColor(name) }}
            >
              {initialsOf(name)}
            </span>
            <span className="font-semibold text-[#111827] text-[13px] truncate">
              {name}
            </span>
          </div>
        );
      },
    },
    {
      header: "Sales Order",
      className: "w-[140px] whitespace-nowrap",
      cell: (inv) =>
        inv.sales_order_id ? (
          <button
            type="button"
            className="text-[13px] font-semibold text-[#9E0000] hover:underline cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/sales-orders/edit/${inv.sales_order_id}`);
            }}
          >
            {inv.sales_order_number || `SO-${inv.sales_order_id}`}
          </button>
        ) : (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/80">
            Unlinked
          </span>
        ),
    },
    {
      header: "Issue",
      className: "w-[120px] whitespace-nowrap",
      cell: (inv) => (
        <span className="text-[13px] font-semibold text-[#111827]">
          {fmtDate(inv.issue_date)}
        </span>
      ),
    },
    {
      header: "Total",
      className: "w-[125px] whitespace-nowrap",
      cell: (inv) => (
        <span className="text-[13px] font-medium text-gray-800 tabular-nums">
          {fmtAmount(inv.total_amount)}
        </span>
      ),
    },
    {
      header: "Paid",
      className: "w-[120px] whitespace-nowrap",
      cell: (inv) => (
        <span className="text-[13px] text-gray-600">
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
      className: "w-[125px] whitespace-nowrap",
      cell: (inv) => {
        const key = (inv.status || "draft").toLowerCase();
        const style = STATUS_STYLE[key] ?? STATUS_STYLE.draft;
        return (
          <span
            className="inline-flex items-center px-2.5 py-1 rounded-full text-[11.5px] font-semibold"
            style={{ background: style.bg, color: style.text }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full mr-1.5 shrink-0"
              style={{ background: style.dot }}
            />
            {formatStatusLabel(inv.status)}
          </span>
        );
      },
    },
    {
      header: "Action",
      className: "w-[190px] whitespace-nowrap",
      headerClassName: "text-center",
      cell: (inv) => (
        <div
          className="flex items-center justify-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            title="Open invoice details in new tab"
            aria-label="Open invoice details in new tab"
            onClick={() => openInvoiceInNewTab(inv.id)}
            className="p-1.5 rounded-md text-gray-500 hover:text-[#9E0000] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
          >
            <ExternalLink className="w-4 h-4" />
          </button>
          {!inv.sales_order_id ? (
            <button
              type="button"
              title="Connect to Sales Order"
              onClick={() => setConnectTarget(inv)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#9E0000]/30 bg-[#FEF2F2] text-[11px] font-semibold text-[#9E0000] hover:bg-[#FEE2E2] transition-colors cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              Connect / Create SO
            </button>
          ) : null}
        </div>
      ),
    },
  ];

  const xeroActions = (
    <div className="flex flex-wrap items-center gap-2">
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
            void refetch();
          } catch (err: any) {
            toast.error(
              err?.response?.data?.error || err?.message || "Sync failed",
              { id: toastId }
            );
          } finally {
            setSyncingXero(false);
          }
        }}
        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-gray-200 bg-white text-[13px] font-semibold text-gray-700 hover:border-[#9E0000]/40 hover:text-[#9E0000] hover:bg-[#FEF2F2]/40 disabled:opacity-50 transition-colors cursor-pointer"
        title="Pull ACCREC invoices from Xero into AmpraCore"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${syncingXero ? "animate-spin" : ""}`} />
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
            void refetch();
          } catch (err: any) {
            toast.error(
              err?.response?.data?.error || err?.message || "Fetch All failed",
              { id: toastId }
            );
          } finally {
            setFetchingXero(false);
          }
        }}
        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#9E0000] hover:bg-[#850000] text-white text-[13px] font-semibold disabled:opacity-50 transition-colors cursor-pointer"
      >
        <CloudDownload className="w-3.5 h-3.5" />
        {fetchingXero ? "Fetching…" : "Fetch All Invoices"}
      </button>
    </div>
  );

  return (
    <DashboardLayout hideHeader>
      <TagGatedSection entityType="sales_invoice" sectionKey="invoice_information">
      <ManagementListShell
        title="Invoice Management"
        subtitle={
          soFilter
            ? `Invoices for sales order #${soFilter}`
            : "AmpraCore invoices linked to sales orders and Xero"
        }
        headerExtra={xeroActions}
        getExportDate={(inv) => inv.issue_date || inv.created_at}
        onExport={(rows) =>
          exportToCsv(`invoices-${new Date().toISOString().slice(0, 10)}`, rows, [
            { header: "Invoice", value: (inv) => inv.invoice_number },
            { header: "Customer", value: (inv) => inv.customer_name || "" },
            {
              header: "Sales Order",
              value: (inv) =>
                inv.sales_order_number ||
                (inv.sales_order_id ? `SO-${inv.sales_order_id}` : "Unlinked"),
            },
            { header: "Xero Linked", value: (inv) => (inv.xero_linked ? "Yes" : "No") },
            { header: "Issue Date", value: (inv) => fmtDate(inv.issue_date) },
            { header: "Total", value: (inv) => String(inv.total_amount ?? "") },
            { header: "Status", value: (inv) => inv.status || "" },
          ])
        }
        kpiCards={kpiCards}
        activeKpiId={activeFilter}
        onKpiSelect={(id) => setActiveFilter(id)}
        searchPlaceholder="Search invoices..."
        searchPredicate={searchPredicate}
        statusOptions={STATUS_OPTIONS}
        activeStatus={activeFilter}
        onStatusChange={setActiveFilter}
        statusPredicate={statusPredicate}
        data={sortedInvoices}
        columns={columns}
        getRowKey={(inv) => inv.id}
        onRowClick={(inv) => openInvoiceInNewTab(inv.id)}
        pageSize={12}
        emptyTitle="No invoices found"
        emptyDescription="Try clearing your search term or selecting a different status."
      />

      {connectTarget && (
        <ConnectInvoiceToSalesOrderModal
          invoiceId={connectTarget.id}
          invoiceNumber={connectTarget.invoice_number}
          onClose={() => setConnectTarget(null)}
          onConnected={() => refetch()}
        />
      )}
      </TagGatedSection>
    </DashboardLayout>
  );
};
