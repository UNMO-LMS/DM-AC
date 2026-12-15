import React, { useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  Edit,
  ExternalLink,
  FileText,
  Mail,
  Package,
  Paperclip,
  Percent,
  Phone,
} from "lucide-react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import toast from "react-hot-toast";
import { StatCard, type StatCardData } from "../../components/dashboard/StatCards";
import { DashboardSidebar } from "../../components/dashboard/DashboardSidebar";
import { DashboardInsightsDrawer } from "../../components/dashboard/DashboardInsightsDrawer";
import { DashboardInsightsTriggerRow } from "../../components/dashboard/DashboardInsightsTriggerRow";
import { DataTable, type ColumnDef } from "../../components/ui/DataTable";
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
import { GoodsReceivedCharts } from "./GoodsReceivedCharts";
import { VendorPerformanceTab } from "../../components/goodsReceived/VendorPerformanceTab";
import { formatGrnAttachmentUrl } from "../../components/goodsReceived/GrnAttachmentList";
import { resolveGrnSourceLabel } from "../../lib/grnFormUtils";

const STATUS_STYLE: Record<string, { bg: string; text: string }> = {
  pending: { bg: "#FFFBEB", text: "#D97706" },
  partial: { bg: "#EFF6FF", text: "#2563EB" },
  received: { bg: "#ECFDF5", text: "#059669" },
};

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";


type TabId = "receipts" | "vendors";

export const GoodsReceivedList: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const poFilterId = searchParams.get("poId");
  const { loading, error, receipts, stats, refetch } = useGoodsReceipts();
  const [activeTab, setActiveTab] = useState<TabId>("receipts");
  const [activeFilter, setActiveFilter] = useState("all");
  const [activeSort, setActiveSort] = useState("recent");
  const [selectedIds, setSelectedIds] = useState<(string | number)[]>([]);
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

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-full p-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
        </div>
      </DashboardLayout>
    );
  }

  if (error || !stats) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center h-full p-12 text-center max-w-lg mx-auto">
          <p className="text-lg font-semibold text-gray-900 mb-2">Could not load goods receipts</p>
          <p className="text-sm text-gray-500 mb-6">{error}</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-5 py-2.5 bg-[#A00000] text-white rounded-full text-sm font-semibold"
          >
            Retry
          </button>
        </div>
      </DashboardLayout>
    );
  }

  const k = stats.kpis;
  const visibleReceipts = poFilterId
    ? receipts.filter((r) => String(r.poId) === poFilterId)
    : receipts;
  const allTrend = calculateTrendData(receipts, "receivedDate");
  const issuesTrend = calculateTrendData(receipts, "receivedDate", undefined, (r) => (r.totalRejectedQty || 0) > 0);
  const volumeTrend = calculateTrendData(receipts, "receivedDate", (r) => (r.totalReceivedQty || 0));

  // Monthly acceptance-rate sparkline for Quality Score
  const qualityTrend = (() => {
    const now = new Date();
    const sparklineData: { value: number }[] = [];
    let thisMonth = 0;
    let lastMonth = 0;
    for (let i = 11; i >= 0; i--) {
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      const inMonth = receipts.filter((r) => {
        const t = new Date(r.receivedDate || r.createdAt || 0);
        return t >= start && t < end;
      });
      const received = inMonth.reduce((s, r) => s + Number(r.totalReceivedQty || 0), 0);
      const accepted = inMonth.reduce((s, r) => s + Number(r.totalAcceptedQty || 0), 0);
      const score = received > 0 ? Math.round((accepted / received) * 100) : 0;
      sparklineData.push({ value: score });
      if (i === 0) thisMonth = score;
      if (i === 1) lastMonth = score;
    }
    let pct = 0;
    if (lastMonth === 0) pct = thisMonth > 0 ? 100 : 0;
    else pct = Math.round(((thisMonth - lastMonth) / lastMonth) * 100);
    const percentage = pct === 0 ? "+-0%" : pct > 0 ? `+${pct}%` : `${pct}%`;
    return { sparklineData, percentage };
  })();

  const statCards: StatCardData[] = [
    {
      title: "Total Receipts",
      value: k.total,
      subtitle: "All GRNs logged",
      percentage: allTrend.percentage,
      icon: <FileText className="text-[#9333EA] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#F3E8FF]",
      sparklineData: allTrend.sparklineData,
      sparklineColor: "#9333EA",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#f3e8ff_0%,_transparent_60%)]",
    },
    {
      title: "Quality Score",
      value: `${k.qualityScore}%`,
      subtitle: "Acceptance rate",
      percentage: qualityTrend.percentage,
      icon: <CheckCircle2 className="text-[#16A34A] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#DCFCE7]",
      sparklineData: qualityTrend.sparklineData,
      sparklineColor: "#16A34A",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#dcfce7_0%,_transparent_60%)]",
    },
    {
      title: "Issues / Pending",
      value: k.issues,
      subtitle: "Needs attention",
      percentage: issuesTrend.percentage,
      icon: <AlertTriangle className="text-[#EA580C] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#FFEDD5]",
      sparklineData: issuesTrend.sparklineData,
      sparklineColor: "#EA580C",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#ffedd5_0%,_transparent_60%)]",
    },
    {
      title: "Items Received",
      value: k.volume.toLocaleString(),
      subtitle: `${k.accepted.toLocaleString()} accepted`,
      percentage: volumeTrend.percentage,
      icon: <Package className="text-[#2563EB] w-[26px] h-[26px]" strokeWidth={2} />,
      iconBgColor: "bg-[#DBEAFE]",
      sparklineData: volumeTrend.sparklineData,
      sparklineColor: "#2563EB",
      gradientClass: "bg-[radial-gradient(circle_at_100%_100%,_#dbeafe_0%,_transparent_60%)]",
    },
  ];

  const columns: ColumnDef<GoodsReceipt>[] = [
    {
      header: "Receipt",
      className: "w-[150px]",
      cell: (g) => {
        const { grn } = grnDisplayNumber(g);
        return (
          <div>
            <span className="font-bold text-[#2563EB]">{grn}</span>
            <div className="text-xs text-gray-400">#{g.id}</div>
          </div>
        );
      },
    },
    {
      header: "Lot Number",
      className: "w-[120px]",
      cell: (g) => <span className="font-semibold text-gray-600">{grnDisplayNumber(g).lot}</span>,
    },
    {
      header: "PO Reference",
      className: "w-[120px]",
      cell: (g) => {
        if (!g.poId) {
          return (
            <span className="font-semibold text-rose-600 bg-rose-50 border border-rose-100 rounded-full px-2.5 py-0.5 text-xs">
              Free Issue
            </span>
          );
        }
        return (
          <button
            type="button"
            className="font-semibold text-gray-900 hover:text-[#A00000] hover:underline"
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
      header: "Vendor/Customer",
      className: "w-[200px]",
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
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0 bg-rose-500">
                FI
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-gray-900 truncate">
                  {(g as any).customerName || "Customer Free Issue"}
                </div>
                <div className="text-xs text-gray-400 truncate">Material Receipt</div>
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
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0 bg-amber-500">
                BP
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-gray-900 truncate">{customerName}</div>
                <div className="text-xs text-gray-400 truncate">Blank PO Replacement</div>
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
          <div className="relative">
            <div
              className="flex items-center gap-2.5"
              onMouseEnter={() => vendorId && openCard(g.id)}
              onMouseLeave={scheduleCloseCard}
            >
              {ppSrc ? (
                <img src={ppSrc} alt={name} className="w-8 h-8 rounded-full object-cover shrink-0" />
              ) : (
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0"
                  style={{ backgroundColor: getAvatarColor(name) }}
                >
                  {initialsOf(name)}
                </div>
              )}
              <div className="min-w-0">
                <div className="font-semibold text-gray-900 truncate">{name}</div>
                {(v?.billingAddress || v?.address) && (
                  <div className="text-xs text-gray-400 truncate">{v.billingAddress || v.address}</div>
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
      header: "Status",
      className: "w-[130px]",
      cell: (g) => {
        const { label, key } = grnDisplayStatus(g);
        const s = STATUS_STYLE[key] ?? STATUS_STYLE.received;
        return (
          <span
            className="inline-flex px-2.5 py-1 rounded-full text-xs font-bold"
            style={{ backgroundColor: s.bg, color: s.text }}
          >
            {label}
          </span>
        );
      },
    },
    {
      header: "Received",
      className: "w-[80px] text-right",
      cell: (g) => (
        <span className="font-semibold text-gray-800">{grnTotalsFromItems(g).totalReceived}</span>
      ),
    },
    {
      header: "Pending",
      className: "w-[80px] text-right",
      cell: (g) => {
        const pending = grnTotalsFromItems(g).totalPending;
        return (
          <span className={pending > 0 ? "font-semibold text-amber-600" : "text-gray-500"}>
            {pending}
          </span>
        );
      },
    },
    {
      header: "Accepted",
      className: "w-[80px] text-right",
      cell: (g) => <span className="font-semibold text-green-600">{g.totalAcceptedQty || 0}</span>,
    },
    {
      header: "Rejected",
      className: "w-[80px] text-right",
      cell: (g) => <span className="font-semibold text-red-500">{g.totalRejectedQty || 0}</span>,
    },
    {
      header: "Attachments",
      className: "w-[120px]",
      cell: (g) => {
        const atts = Array.isArray(g.attachments) ? g.attachments : [];
        if (atts.length === 0) {
          return <span className="text-gray-400 text-xs">—</span>;
        }
        const first = atts[0];
        const filename = first.split("/").pop() || first;
        const url = formatGrnAttachmentUrl(first, g.poId);

        return (
          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              title={atts.length > 1 ? `${atts.length} files attached: ${atts.map((a) => a.split("/").pop()).join(", ")}` : filename}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold border border-blue-200 transition-colors"
            >
              <Paperclip className="w-3.5 h-3.5 text-[#A00000]" />
              <span>{atts.length} file{atts.length > 1 ? "s" : ""}</span>
              <ExternalLink className="w-3 h-3 text-blue-500" />
            </a>
          </div>
        );
      },
    },
    {
      header: "Date",
      className: "w-[110px]",
      cell: (g) => <span className="text-gray-600">{fmtDate(g.receivedDate || g.updatedAt)}</span>,
    },
    {
      header: "Action",
      className: "w-[70px]",
      cell: (g) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/goods-received/edit/${g.id}`);
          }}
          className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
        >
          <Edit className="w-4 h-4" />
        </button>
      ),
    },
  ];

  const insightsPanel = (
    <DashboardSidebar
      embedInDrawer
      className="!w-full !max-w-full !static !top-auto shrink-0"
      todayStats={[
        {
          label: "Quality Score",
          value: `${k.qualityScore}%`,
          icon: <CheckCircle2 className="w-[22px] h-[22px]" />,
          iconBg: "bg-[#F0FDF4]",
          iconColor: "text-[#059669]",
        },
        {
          label: "Items Received",
          value: k.volume.toLocaleString(),
          icon: <Package className="w-[22px] h-[22px]" />,
          iconBg: "bg-[#EBF4FF]",
          iconColor: "text-[#2563EB]",
        },
        {
          label: "Total GRNs",
          value: String(k.total),
          icon: <Percent className="w-[22px] h-[22px]" />,
          iconBg: "bg-[#F3E8FF]",
          iconColor: "text-[#9333EA]",
        },
      ]}
      recentActivity={stats.recentActivity.map((a, i) => ({
        id: i,
        action: a.action,
        company: a.details,
        time: a.time,
        type: "grn",
        href: (a.action?.includes("Deleted") || a.grnId == null) ? undefined : `/goods-received/edit/${a.grnId}`,
      }))}
      topEntitiesTitle="Recent Receipts"
      topEntities={receipts.slice(0, 3).map((g) => ({
        id: g.id,
        name: grnDisplayNumber(g).grn,
        subtitle: g.purchaseOrder?.vendor?.vendorName || "—",
        value: `${g.totalReceivedQty || 0} received`,
        subvalue: grnDisplayStatus(g).label,
        href: `/goods-received/edit/${g.id}`,
      }))}
    />
  );

  return (
    <DashboardLayout>
      <DashboardInsightsDrawer title="Goods Received Insights & Activity" panel={insightsPanel}>
      <div className="p-4 sm:p-6 md:p-8 w-full min-w-0 max-w-[1600px] mx-auto">
        <div className="w-full min-w-0 flex flex-col gap-6 pb-8">
            <DashboardInsightsTriggerRow />
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-4 lg:gap-5 w-full min-w-0">
              {statCards.map((card, idx) => (
                <StatCard key={idx} {...card} index={idx} />
              ))}
            </div>
            <GoodsReceivedCharts stats={stats} receipts={receipts} />

            <div className="flex items-center gap-2 border-b border-gray-200">
              {(
                [
                  { id: "receipts" as const, label: "Recent Receipts" },
                  { id: "vendors" as const, label: "Vendor Performance" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors ${
                    activeTab === tab.id
                      ? "border-[#A00000] text-[#A00000]"
                      : "border-transparent text-gray-500 hover:text-gray-700"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === "receipts" ? (
              <DataTable
                title={poFilterId ? `GRNs for PO #${poFilterId}` : "Recent Receipts"}
                description={
                  poFilterId
                    ? "Goods receipts linked to this purchase order"
                    : "Goods received against purchase orders"
                }
                data={visibleReceipts}
                columns={columns}
                getRowLink={(g) => `/goods-received/edit/${g.id}`}
                searchPlaceholder="Search GRN, PO, vendor..."
                searchPredicate={(g, term) => {
                  const s = term.toLowerCase();
                  return (
                    (g.grnNumber?.toLowerCase().includes(s) ?? false) ||
                    (g.lotNumber?.toLowerCase().includes(s) ?? false) ||
                    (g.purchaseOrder?.poNumber?.toLowerCase().includes(s) ?? false) ||
                    (g.purchaseOrder?.vendor?.vendorName?.toLowerCase().includes(s) ?? false)
                  );
                }}
                filterOptions={[
                  { label: "All Statuses", value: "all" },
                  { label: "Pending", value: "pending" },
                  { label: "Partially Received", value: "partial" },
                  { label: "Received", value: "received" },
                ]}
                activeFilter={activeFilter}
                onFilterChange={setActiveFilter}
                filterPredicate={(g, f) =>
                  !f || f === "all" || grnDisplayStatus(g).key === f
                }
                sortOptions={[
                  { label: "Most Recent", value: "recent" },
                  { label: "Oldest", value: "oldest" },
                ]}
                activeSort={activeSort}
                onSortChange={setActiveSort}
                sortPredicate={(a, b, sortValue) => {
                  const da = new Date(a.receivedDate || a.updatedAt || a.createdAt || 0).getTime();
                  const db = new Date(b.receivedDate || b.updatedAt || b.createdAt || 0).getTime();
                  return sortValue === "oldest" ? da - db : db - da;
                }}
                onExport={(rows) =>
                  exportToCsv(`goods-receipts-${new Date().toISOString().slice(0, 10)}`, rows, [
                    { header: "GRN", value: (g) => grnDisplayNumber(g).grn },
                    { header: "Lot", value: (g) => grnDisplayNumber(g).lot },
                    { header: "PO", value: (g) => g.purchaseOrder?.poNumber || String(g.poId) },
                    { header: "Vendor", value: (g) => g.purchaseOrder?.vendor?.vendorName || "" },
                    { header: "Status", value: (g) => grnDisplayStatus(g).label },
                    { header: "Received", value: (g) => String(g.totalReceivedQty ?? "") },
                    { header: "Accepted", value: (g) => String(g.totalAcceptedQty ?? "") },
                    { header: "Rejected", value: (g) => String(g.totalRejectedQty ?? "") },
                    { header: "Date", value: (g) => fmtDate(g.receivedDate) },
                  ])
                }
                getExportDate={(g) => g.receivedDate || g.createdAt}
                selectable
                selectedIds={selectedIds}
                onSelectionChange={setSelectedIds}
                getItemId={(g) => g.id}
                renderBulkActions={(ids, clearSelection) => (
                  <>
                    <button
                      onClick={() => {
                        toast.success(`Marked ${ids.length} Goods Receipt(s) as Received`);
                        clearSelection();
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 hover:bg-gray-50 text-gray-700 transition-colors"
                    >
                      Mark as Received
                    </button>
                    <button
                      onClick={() => {
                        toast.success(`Exported ${ids.length} Goods Receipt(s)`);
                        clearSelection();
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 text-gray-700 transition-colors"
                    >
                      Export Selected ({ids.length})
                    </button>
                  </>
                )}
              />
            ) : (
              <VendorPerformanceTab rows={stats.vendorPerformance} />
            )}
        </div>
      </div>
      </DashboardInsightsDrawer>
    </DashboardLayout>
  );
};
