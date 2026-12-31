import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Download, ExternalLink, Mail, Paperclip, Pencil, Phone } from "lucide-react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import {
  ManagementListShell,
  type ManagementStatusOption,
  type ManagementTableColumn,
} from "../../components/dashboard/ManagementListShell";
import type { ManagementKpiCardItem } from "../../components/dashboard/ManagementKpiCards";
import { HoverProfileCard } from "../../components/ui/HoverProfileCard";
import { useGoodsReceipts } from "../../hooks/useGoodsReceipts";
import { exportToCsv } from "../../lib/exportCsv";
import { getAvatarColor, initialsOf } from "../../lib/tableConfig";
import { calculateTrendData } from "../../lib/trendUtils";
import type { GoodsReceipt } from "../../types/goodsReceipt.types";
import {
  grnDisplayNumber,
  grnDisplayStatus,
  grnTotalsFromItems,
} from "../../types/goodsReceipt.types";
import { VendorPerformanceTab } from "../../components/goodsReceived/VendorPerformanceTab";
import { NotificationBellButton } from "../../components/notifications/NotificationBellButton";
import { formatGrnAttachmentUrl } from "../../components/goodsReceived/GrnAttachmentList";
import { resolveGrnSourceLabel } from "../../lib/grnFormUtils";

const STATUS_STYLE: Record<string, { bg: string; text: string; dot: string }> = {
  pending: { bg: "#FFF7ED", text: "#C26D1F", dot: "#EA580C" },
  partial: { bg: "#EFF6FF", text: "#2563EB", dot: "#3B82F6" },
  received: { bg: "#DCFCE7", text: "#15803D", dot: "#16A34A" },
};

const STATUS_OPTIONS: ManagementStatusOption[] = [
  { label: "All Status", value: "all" },
  { label: "Pending", value: "pending" },
  { label: "Partially Received", value: "partial" },
  { label: "Received", value: "received" },
  { label: "Issues / Rejected", value: "issues" },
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

type TabId = "receipts" | "vendors";

export const GoodsReceivedList: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const poFilterId = searchParams.get("poId");
  const { loading, error, receipts, stats, refetch } = useGoodsReceipts();
  const [activeTab, setActiveTab] = useState<TabId>("receipts");
  const [activeFilter, setActiveFilter] = useState("all");
  const [hoveredRowId, setHoveredRowId] = useState<number | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const openCard = (id: number) => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setHoveredRowId(id);
  };

  const scheduleCloseCard = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setHoveredRowId(null), 120);
  };

  useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    []
  );

  useEffect(() => {
    if (location.pathname === "/goods-received" || location.pathname === "/goods-received/") {
      refetch();
    }
  }, [location.pathname, refetch]);

  const visibleReceipts = useMemo(() => {
    const base = poFilterId
      ? receipts.filter((r) => String(r.poId) === poFilterId)
      : receipts;
    return [...base].sort((a, b) => {
      const da = new Date(a.receivedDate || a.updatedAt || a.createdAt || 0).getTime();
      const db = new Date(b.receivedDate || b.updatedAt || b.createdAt || 0).getTime();
      return db - da;
    });
  }, [receipts, poFilterId]);

  const searchPredicate = useCallback((g: GoodsReceipt, term: string) => {
    const s = term.toLowerCase();
    return (
      (g.grnNumber?.toLowerCase().includes(s) ?? false) ||
      (g.lotNumber?.toLowerCase().includes(s) ?? false) ||
      (g.purchaseOrder?.poNumber?.toLowerCase().includes(s) ?? false) ||
      (g.purchaseOrder?.vendor?.vendorName?.toLowerCase().includes(s) ?? false) ||
      ((g as any).customerName?.toLowerCase().includes(s) ?? false)
    );
  }, []);

  const statusPredicate = useCallback((g: GoodsReceipt, filterValue: string) => {
    if (!filterValue || filterValue === "all") return true;
    if (filterValue === "issues") return (g.totalRejectedQty || 0) > 0;
    return grnDisplayStatus(g).key === filterValue;
  }, []);

  if (loading) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex items-center justify-center h-full min-h-[60vh] p-12">
          <div className="animate-spin rounded-full h-11 w-11 border-b-2 border-[#9E0000]" />
        </div>
      </DashboardLayout>
    );
  }

  if (error || !stats) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex flex-col items-center justify-center h-full min-h-[60vh] p-12 text-center max-w-lg mx-auto">
          <p className="text-lg font-semibold text-gray-900 mb-2">
            Could not load goods receipts
          </p>
          <p className="text-sm text-gray-500 mb-6">{error || "Unknown error"}</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-4 py-2 bg-[#9E0000] text-white rounded-lg text-sm font-semibold hover:bg-[#820000] cursor-pointer"
          >
            Retry
          </button>
        </div>
      </DashboardLayout>
    );
  }

  const k = stats.kpis;
  const pendingCount = receipts.filter((r) => grnDisplayStatus(r).key === "pending").length;
  const partialCount = receipts.filter((r) => grnDisplayStatus(r).key === "partial").length;
  const receivedCount = receipts.filter((r) => grnDisplayStatus(r).key === "received").length;

  const allTrend = calculateTrendData(receipts, "receivedDate");
  const pendingTrend = calculateTrendData(
    receipts,
    "receivedDate",
    undefined,
    (r) => grnDisplayStatus(r).key === "pending"
  );
  const partialTrend = calculateTrendData(
    receipts,
    "receivedDate",
    undefined,
    (r) => grnDisplayStatus(r).key === "partial"
  );
  const receivedTrend = calculateTrendData(
    receipts,
    "receivedDate",
    undefined,
    (r) => grnDisplayStatus(r).key === "received"
  );
  const issuesTrend = calculateTrendData(
    receipts,
    "receivedDate",
    undefined,
    (r) => (r.totalRejectedQty || 0) > 0
  );

  const kpiCards: ManagementKpiCardItem[] = [
    {
      id: "all",
      label: "All Receipts",
      count: k.total,
      amount: `${k.qualityScore}% quality`,
      changePercent: allTrend.percentage,
      sparklineData: allTrend.sparklineData,
      accentColor: "#9E0000",
      activeBackground: "linear-gradient(135deg, #A80000 0%, #8A0000 100%)",
    },
    {
      id: "pending",
      label: "Pending",
      count: pendingCount,
      amount: "Awaiting receipt",
      changePercent: pendingTrend.percentage,
      sparklineData: pendingTrend.sparklineData,
      accentColor: "#C26D1F",
      activeBackground: "linear-gradient(135deg, #D97706 0%, #B45309 100%)",
    },
    {
      id: "partial",
      label: "Partial",
      count: partialCount,
      amount: "Partial qty",
      changePercent: partialTrend.percentage,
      sparklineData: partialTrend.sparklineData,
      accentColor: "#2563EB",
      activeBackground: "linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)",
    },
    {
      id: "received",
      label: "Received",
      count: receivedCount,
      amount: `${k.accepted.toLocaleString()} accepted`,
      changePercent: receivedTrend.percentage,
      sparklineData: receivedTrend.sparklineData,
      accentColor: "#15803D",
      activeBackground: "linear-gradient(135deg, #16A34A 0%, #15803D 100%)",
    },
    {
      id: "issues",
      label: "Issues / Rejected",
      count: k.issues,
      amount: `${k.volume.toLocaleString()} items`,
      changePercent: issuesTrend.percentage,
      sparklineData: issuesTrend.sparklineData,
      accentColor: "#C81E1E",
      activeBackground: "linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)",
    },
  ];

  const columns: ManagementTableColumn<GoodsReceipt>[] = [
    {
      header: "Receipt",
      className: "w-[140px] whitespace-nowrap",
      cell: (g) => {
        const { grn } = grnDisplayNumber(g);
        return (
          <div className="leading-tight">
            <div className="font-semibold text-[#9E0000] text-[13px]">{grn}</div>
            <div className="text-[11px] text-gray-400 mt-0.5">#{g.id}</div>
          </div>
        );
      },
    },
    {
      header: "Lot Number",
      className: "w-[115px] whitespace-nowrap",
      cell: (g) => (
        <span className="text-[13px] font-medium text-gray-700">
          {grnDisplayNumber(g).lot}
        </span>
      ),
    },
    {
      header: "PO Reference",
      className: "w-[120px] whitespace-nowrap",
      cell: (g) => {
        if (!g.poId) {
          return (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold text-rose-600 bg-rose-50 border border-rose-100">
              Free Issue
            </span>
          );
        }
        return (
          <button
            type="button"
            className="text-[13px] font-semibold text-[#111827] hover:text-[#9E0000] hover:underline cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/purchase-orders/edit/${g.poId}`);
            }}
          >
            {g.purchaseOrder?.poNumber || `PO-${g.poId}`}
          </button>
        );
      },
    },
    {
      header: "Vendor / Customer",
      className: "min-w-[200px]",
      cell: (g) => {
        const ownership =
          (g.items || []).find((it: any) => it.ownershipSource)?.ownershipSource ||
          (g.items || []).find((it: any) => it.ownership_source)?.ownership_source ||
          null;
        const blankPo =
          !!(g as any).isBlankPoReplacement ||
          String(ownership || "").toLowerCase() === "blank_po_replacement" ||
          (!!(g.purchaseOrder as any)?.customerId &&
            !(g.purchaseOrder as any)?.vendorId &&
            !(g.purchaseOrder as any)?.vendor);
        const sourceLabel = resolveGrnSourceLabel({
          isFreeIssue: !!(g as any).isFreeIssue && !blankPo,
          grnNumber: g.grnNumber,
          poId: g.poId,
          poType: (g.purchaseOrder as any)?.poType,
          isBlankPo: blankPo,
          customerId: (g.purchaseOrder as any)?.customerId,
          vendorId: (g.purchaseOrder as any)?.vendorId ?? (g.purchaseOrder as any)?.vendor?.id,
          ownershipSource: ownership ? String(ownership) : null,
        });

        if (!g.poId || ((g as any).isFreeIssue && !blankPo)) {
          return (
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-[10.5px] bg-rose-500">
                FI
              </span>
              <div className="min-w-0 leading-tight">
                <div className="font-semibold text-[#111827] text-[13px] truncate">
                  {(g as any).customerName || "Customer Free Issue"}
                </div>
                <div className="text-[11px] text-gray-400 truncate mt-0.5">
                  Material Receipt
                </div>
              </div>
            </div>
          );
        }

        if (blankPo || sourceLabel === "Blank PO Replacement") {
          const customerName =
            (g as any).customerName ||
            (g.purchaseOrder as any)?.customer?.customerName ||
            (g.purchaseOrder as any)?.customer_name ||
            "Customer";
          return (
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-[10.5px] bg-amber-500">
                BP
              </span>
              <div className="min-w-0 leading-tight">
                <div className="font-semibold text-[#111827] text-[13px] truncate">
                  {customerName}
                </div>
                <div className="text-[11px] text-gray-400 truncate mt-0.5">
                  Blank PO Replacement
                </div>
              </div>
            </div>
          );
        }

        const v = g.purchaseOrder?.vendor;
        const name = v?.vendorName || "Unknown Vendor";
        const vendorId = v?.id;
        const phone = v?.phoneNo || "—";
        const email = v?.emailAddress || "—";
        const specialty = v?.speciality || "N/A";
        const pp = v?.profilePicture;
        const ppSrc = pp ? (pp.startsWith("http") || pp.startsWith("/") ? pp : `/${pp}`) : null;

        return (
          <div
            className="relative inline-block max-w-[240px]"
            onMouseEnter={() => vendorId && openCard(g.id)}
            onMouseLeave={scheduleCloseCard}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {ppSrc ? (
                <img
                  src={ppSrc}
                  alt={name}
                  className="shrink-0 w-7 h-7 rounded-full object-cover"
                />
              ) : (
                <span
                  className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-[10.5px] tracking-tight"
                  style={{ background: getAvatarColor(name) }}
                >
                  {initialsOf(name)}
                </span>
              )}
              <div className="min-w-0 leading-tight">
                <div className="font-semibold text-[#111827] text-[13px] truncate">
                  {name}
                </div>
                {(v?.billingAddress || v?.address) && (
                  <div className="text-[11px] text-gray-400 truncate mt-0.5">
                    {v.billingAddress || v.address}
                  </div>
                )}
              </div>
            </div>
            {hoveredRowId === g.id && vendorId && (
              <HoverProfileCard
                name={name}
                initials={initialsOf(name)}
                avatarColor={getAvatarColor(name)}
                profilePicture={pp ?? undefined}
                status={v?.status ?? undefined}
                viewPath={`/vendors/edit/${vendorId}`}
                onMouseEnter={() => openCard(g.id)}
                onMouseLeave={scheduleCloseCard}
                fields={[
                  { label: "Phone", value: phone, icon: <Phone size={12} /> },
                  { label: "Email", value: email, icon: <Mail size={12} /> },
                  { label: "Specialty", value: specialty },
                ]}
              />
            )}
          </div>
        );
      },
    },
    {
      header: "Received",
      className: "w-[90px] text-right whitespace-nowrap",
      headerClassName: "text-right",
      cell: (g) => (
        <span className="text-[13px] font-semibold text-[#111827] tabular-nums">
          {grnTotalsFromItems(g).totalReceived}
        </span>
      ),
    },
    {
      header: "Pending",
      className: "w-[85px] text-right whitespace-nowrap",
      headerClassName: "text-right",
      cell: (g) => {
        const pending = grnTotalsFromItems(g).totalPending;
        return (
          <span
            className={`text-[13px] tabular-nums ${
              pending > 0 ? "font-semibold text-amber-600" : "text-gray-500"
            }`}
          >
            {pending}
          </span>
        );
      },
    },
    /*
    {
      header: "Accepted",
      className: "w-[90px] text-right whitespace-nowrap",
      headerClassName: "text-right",
      cell: (g) => (
        <span className="text-[13px] font-semibold text-[#15803D] tabular-nums">
          {g.totalAcceptedQty || 0}
        </span>
      ),
    },
    {
      header: "Rejected",
      className: "w-[85px] text-right whitespace-nowrap",
      headerClassName: "text-right",
      cell: (g) => (
        <span className="text-[13px] font-semibold text-[#DC2626] tabular-nums">
          {g.totalRejectedQty || 0}
        </span>
      ),
    },
    */
    {
      header: "Attachments",
      className: "w-[110px] whitespace-nowrap",
      cell: (g) => {
        const atts = Array.isArray(g.attachments) ? g.attachments : [];
        if (atts.length === 0) {
          return <span className="text-gray-400 text-[12px]">—</span>;
        }
        const first = atts[0];
        const filename = first.split("/").pop() || first;
        const url = formatGrnAttachmentUrl(first, g.poId);

        return (
          <div className="flex items-center" onClick={(e) => e.stopPropagation()}>
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              title={
                atts.length > 1
                  ? `${atts.length} files attached: ${atts.map((a) => a.split("/").pop()).join(", ")}`
                  : filename
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11.5px] font-semibold border border-blue-200 transition-colors"
            >
              <Paperclip className="w-3 h-3 text-[#9E0000]" />
              <span>
                {atts.length} file{atts.length > 1 ? "s" : ""}
              </span>
              <ExternalLink className="w-3 h-3 text-blue-500" />
            </a>
          </div>
        );
      },
    },
    {
      header: "Date",
      className: "w-[115px] whitespace-nowrap",
      cell: (g) => (
        <span className="text-[13px] font-semibold text-[#111827]">
          {fmtDate(g.receivedDate || g.updatedAt)}
        </span>
      ),
    },
    {
      header: "Status",
      className: "w-[130px] whitespace-nowrap",
      cell: (g) => {
        const { label, key } = grnDisplayStatus(g);
        const style = STATUS_STYLE[key] ?? STATUS_STYLE.received;
        return (
          <span
            className="inline-flex items-center px-2.5 py-1 rounded-full text-[11.5px] font-semibold"
            style={{ background: style.bg, color: style.text }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full mr-1.5 shrink-0"
              style={{ background: style.dot }}
            />
            {label}
          </span>
        );
      },
    },
    {
      header: "Action",
      className: "w-[72px] whitespace-nowrap",
      headerClassName: "text-center",
      cell: (g) => (
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/goods-received/edit/${g.id}`);
            }}
            className="p-1.5 rounded-md text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
            title="Edit"
            aria-label="Edit goods receipt"
          >
            <Pencil className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const tabSwitcher = (
    <div className="inline-flex flex-wrap items-center rounded-lg bg-gray-100 p-0.5 border border-gray-200/80 max-w-full">
      {(
        [
          { id: "receipts" as const, label: "Recent Receipts" },
          { id: "vendors" as const, label: "Vendor Performance" },
        ] as const
      ).map((tab) => {
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`h-8 px-3 rounded-md text-[12.5px] font-semibold transition-all cursor-pointer ${
              active
                ? "bg-white text-[#9E0000] shadow-xs"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );

  const pageTitle = poFilterId
    ? `Goods Received · PO #${poFilterId}`
    : "Goods Received Management";

  if (activeTab === "vendors") {
    const exportVendorPerformance = () =>
      exportToCsv(
        `vendor-performance-${new Date().toISOString().slice(0, 10)}`,
        stats.vendorPerformance,
        [
          { header: "Vendor", value: (v) => v.vendorName },
          { header: "GRNs", value: (v) => v.grnCount },
          { header: "Received Qty", value: (v) => v.receivedQty },
          { header: "Accepted", value: (v) => v.acceptedQty },
          { header: "Rejected", value: (v) => v.rejectedQty },
          { header: "Accept Rate", value: (v) => `${v.acceptanceRate}%` },
          { header: "Reject Rate", value: (v) => `${v.rejectionRate}%` },
        ]
      );

    return (
      <DashboardLayout hideHeader>
        <div className="w-full min-w-0 max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-7 py-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-[22px] sm:text-[24px] font-bold text-[#111827] tracking-tight leading-tight">
                {pageTitle}
              </h1>
              {poFilterId && (
                <p className="text-[12.5px] text-gray-500 mt-0.5 leading-snug">
                  Vendor delivery and acceptance performance
                </p>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              {tabSwitcher}
              <NotificationBellButton />
              <button
                type="button"
                onClick={exportVendorPerformance}
                className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg bg-white border border-gray-200 text-[13px] font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.03)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-gray-500" />
                <span>Export</span>
              </button>
              <button
                type="button"
                onClick={() => navigate("/goods-received/add")}
                className="inline-flex items-center justify-center h-9 px-4 rounded-lg bg-[#9E0000] hover:bg-[#820000] text-white text-[13px] font-semibold transition-colors shadow-[0_1px_2px_rgba(16,24,40,0.08)] cursor-pointer"
              >
                New GRN
              </button>
            </div>
          </div>

          <VendorPerformanceTab rows={stats.vendorPerformance} />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout hideHeader>
      <ManagementListShell
        title={pageTitle}
        subtitle={
          poFilterId ? "Goods receipts linked to this purchase order" : undefined
        }
        headerExtra={tabSwitcher}
        primaryActionLabel="New GRN"
        onPrimaryAction={() => navigate("/goods-received/add")}
        getExportDate={(g) => g.receivedDate || g.createdAt}
        onExport={(rows) =>
          exportToCsv(`goods-receipts-${new Date().toISOString().slice(0, 10)}`, rows, [
            { header: "GRN", value: (g) => grnDisplayNumber(g).grn },
            { header: "Lot", value: (g) => grnDisplayNumber(g).lot },
            { header: "PO", value: (g) => g.purchaseOrder?.poNumber || String(g.poId || "") },
            { header: "Vendor", value: (g) => g.purchaseOrder?.vendor?.vendorName || "" },
            { header: "Status", value: (g) => grnDisplayStatus(g).label },
            { header: "Received", value: (g) => String(g.totalReceivedQty ?? "") },
            { header: "Accepted", value: (g) => String(g.totalAcceptedQty ?? "") },
            { header: "Rejected", value: (g) => String(g.totalRejectedQty ?? "") },
            { header: "Date", value: (g) => fmtDate(g.receivedDate) },
          ])
        }
        kpiCards={kpiCards}
        activeKpiId={activeFilter}
        onKpiSelect={(id) => setActiveFilter(id)}
        searchPlaceholder="Search GRN, Lot, PO, Vendor..."
        searchPredicate={searchPredicate}
        statusOptions={STATUS_OPTIONS}
        activeStatus={activeFilter}
        onStatusChange={setActiveFilter}
        statusPredicate={statusPredicate}
        data={visibleReceipts}
        columns={columns}
        getRowKey={(g) => g.id}
        getRowLink={(g) => `/goods-received/edit/${g.id}`}
        pageSize={12}
        emptyTitle="No goods receipts found"
        emptyDescription="Try clearing your search term or selecting a different status."
      />
    </DashboardLayout>
  );
};
