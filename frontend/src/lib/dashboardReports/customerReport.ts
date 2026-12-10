import { customerService } from "../../api/customerService";
import { salesOrderService } from "../../api/salesOrderService";
import type { DashboardReport, DashboardReportCard, CustomerGrowthPoint, CustomerMixItem } from "./types";

function pad2(num: number) {
  return String(num).padStart(2, "0");
}

function formatRevenue(val: number | string | undefined | null): string {
  if (val == null) return "£0.0";
  const num = typeof val === "string" ? parseFloat(val.replace(/[^0-9.-]/g, "")) || 0 : Number(val);
  return `£${num.toFixed(1)}`;
}

export async function buildCustomerAnalyticsReport(): Promise<DashboardReport> {
  const [statsRes, customersRes, orders] = await Promise.all([
    customerService.getDashboardStats().catch(() => ({ ok: false, data: null as any })),
    customerService.getAllCustomers().catch(() => ({ ok: false, customers: [] })),
    salesOrderService.getAll().catch(() => []),
  ]);

  const stats = statsRes?.data;
  const customers = customersRes?.customers || [];

  const now = new Date();
  const currentMonthIdx = now.getMonth();
  const currentYear = now.getFullYear();

  const isCurrentMonth = (dateStr?: string | null) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    return !isNaN(d.getTime()) && d.getFullYear() === currentYear && d.getMonth() === currentMonthIdx;
  };

  const monthOrders = orders.filter((o) => isCurrentMonth(o.created_at));
  const monthRevenue = monthOrders.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);

  const totalCustomers = stats?.kpis?.totalCustomers ?? customers.length ?? 0;
  const newThisMonth = stats?.kpis?.newThisMonth ?? 0;
  const activeMembers =
    stats?.kpis?.activeMembers ??
    customers.filter((c) => (c.status || "").toLowerCase() === "active").length;
  const activePercentage =
    stats?.kpis?.activePercentage ??
    (totalCustomers > 0 ? Math.round((activeMembers / totalCustomers) * 100) : 0);
  const totalRevenue = monthRevenue > 0 ? monthRevenue : (stats?.kpis?.revenueThisMonth ?? stats?.kpis?.totalRevenue ?? 0);

  // 1. Report Period & Growth Trend (3-month acquisition trend ending in current month)
  const monthsUpper = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const monthsShort = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const endDay = new Date(currentYear, currentMonthIdx + 1, 0).getDate();

  const periodLabel = `01 ${monthsUpper[currentMonthIdx]} – ${pad2(endDay)} ${monthsUpper[currentMonthIdx]} ${currentYear}`;

  const growthPoints: CustomerGrowthPoint[] = [];
  for (let i = 0; i < 3; i++) {
    const mIdx = (currentMonthIdx - 2 + i + 12) % 12;
    const mYear = currentMonthIdx - 2 + i < 0 ? currentYear - 1 : currentYear;
    const mName = monthsShort[mIdx];
    const newCount = customers.filter((c) => {
      if (!c.createdAt) return false;
      const d = new Date(c.createdAt);
      return !isNaN(d.getTime()) && d.getFullYear() === mYear && d.getMonth() === mIdx;
    }).length;
    const monthCustIds = new Set(
      orders
        .filter((o) => {
          if (!o.created_at) return false;
          const d = new Date(o.created_at);
          return !isNaN(d.getTime()) && d.getFullYear() === mYear && d.getMonth() === mIdx;
        })
        .map((o) => o.customer_id)
        .filter(Boolean)
    );
    growthPoints.push({
      month: mName,
      newCount,
      returningCount: Math.max(0, monthCustIds.size - newCount),
    });
  }

  // Ensure positive max val for SVG chart scaling
  const maxValInPoints = Math.max(0, ...growthPoints.map((p) => Math.max(p.newCount, p.returningCount)));
  const maxGrowthVal = Math.max(5, Math.ceil((maxValInPoints + 2) / 5) * 5);

  // 2. Customer Mix (Current customer distribution)
  const tierColorMap: Record<string, string> = {
    Bronze: "#D97706",
    Gold: "#EAB308",
    VIP: "#7C3AED",
    Platinum: "#2563EB",
    Silver: "#6B7280",
    "Not Set": "#94A3B8",
  };

  const tierCounts: Record<string, number> = {
    Bronze: 0,
    Gold: 0,
    VIP: 0,
    Platinum: 0,
    Silver: 0,
    "Not Set": 0,
  };

  for (const c of customers) {
    const rawTier = (c.customerTier || "").trim();
    const match = Object.keys(tierCounts).find((k) => k.toLowerCase() === rawTier.toLowerCase());
    if (match) tierCounts[match]++;
    else tierCounts["Not Set"]++;
  }

  const mixTotal = Object.values(tierCounts).reduce((a, b) => a + b, 0);
  const mixItems: CustomerMixItem[] = [
    {
      name: "Bronze",
      color: tierColorMap.Bronze,
      percentage: mixTotal > 0 ? `${Math.round((tierCounts.Bronze / mixTotal) * 100)}%` : "0%",
    },
    {
      name: "Gold",
      color: tierColorMap.Gold,
      percentage: mixTotal > 0 ? `${Math.round((tierCounts.Gold / mixTotal) * 100)}%` : "0%",
    },
    {
      name: "VIP",
      color: tierColorMap.VIP,
      percentage: mixTotal > 0 ? `${Math.round((tierCounts.VIP / mixTotal) * 100)}%` : "0%",
    },
    {
      name: "Platinum",
      color: tierColorMap.Platinum,
      percentage: mixTotal > 0 ? `${Math.round((tierCounts.Platinum / mixTotal) * 100)}%` : "0%",
    },
    {
      name: "Silver",
      color: tierColorMap.Silver,
      percentage: mixTotal > 0 ? `${Math.round((tierCounts.Silver / mixTotal) * 100)}%` : "0%",
    },
    {
      name: "Not Set",
      color: tierColorMap["Not Set"],
      percentage: mixTotal > 0 ? `${Math.round((tierCounts["Not Set"] / mixTotal) * 100)}%` : "0%",
    },
  ];

  // 3. Customer Data Breakdown Cards
  // Card 1: Status
  const activeCount = customers.filter((c) => (c.status || "").toLowerCase() === "active").length;
  const pendingCount = customers.filter((c) => (c.status || "").toLowerCase() === "pending").length;
  const statusTotal = Math.max(activeCount + pendingCount, 1);

  const statusCard: DashboardReportCard = {
    title: "Status",
    accent: "#16A34A",
    kind: "progressBar",
    rows: [
      {
        label: "Active",
        value: pad2(activeCount),
        extra: String(Math.round((activeCount / statusTotal) * 100)),
        detail: "#10B981",
      },
      {
        label: "Pending",
        value: pad2(pendingCount),
        extra: String(Math.round((pendingCount / statusTotal) * 100)),
        detail: "#F59E0B",
      },
    ],
  };

  // Card 2: Payment Terms
  const paymentCounts = new Map<string, number>();
  for (const c of customers) {
    const pt = (c.paymentTerms || "").trim() || "N/A";
    paymentCounts.set(pt, (paymentCounts.get(pt) || 0) + 1);
  }

  const paymentRows = Array.from(paymentCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([term, count]) => ({
      label: term,
      value: `${pad2(count)} Customers`,
    }));

  const paymentCard: DashboardReportCard = {
    title: "Payment Terms",
    accent: "#F59E0B",
    kind: "default",
    rows: paymentRows.length > 0 ? paymentRows : [{ label: "No payment terms", value: "—" }],
  };

  // Card 3: Shipping Method
  const shippingCounts = new Map<string, number>();
  for (const c of customers) {
    const sm = (c.shippingMethod || "").trim() || "N/A";
    shippingCounts.set(sm, (shippingCounts.get(sm) || 0) + 1);
  }

  const shippingRows = Array.from(shippingCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([method, count]) => ({
      label: method,
      value: `${pad2(count)} Customers`,
    }));

  const shippingCard: DashboardReportCard = {
    title: "Shipping Method",
    accent: "#2563EB",
    kind: "default",
    rows: shippingRows.length > 0 ? shippingRows : [{ label: "No shipping method", value: "—" }],
  };

  // Card 4: Recent Activities
  const recentNew = customers.filter((c) => isCurrentMonth(c.createdAt)).length;
  const recentRemoved = 0;
  const activityTotal = Math.max(recentNew + recentRemoved, 1);

  const activitiesCard: DashboardReportCard = {
    title: "Recent Activities",
    accent: "#7C3AED",
    kind: "progressBar",
    rows: [
      {
        label: "New Customers",
        value: pad2(recentNew),
        extra: String(Math.round((recentNew / activityTotal) * 100)),
        detail: "#1D2398",
      },
      {
        label: "Removed Customers",
        value: pad2(recentRemoved),
        extra: String(Math.round((recentRemoved / activityTotal) * 100)),
        detail: "#DC2626",
      },
    ],
  };

  // Card 5: Top Customers by Spend
  const spendByCustomer = new Map<string, { name: string; total: number }>();
  for (const o of monthOrders) {
    const cName = o.customer_name || `Customer #${o.customer_id || ""}`;
    const cur = spendByCustomer.get(cName) || { name: cName, total: 0 };
    cur.total += Number(o.total_amount) || 0;
    spendByCustomer.set(cName, cur);
  }

  let topCustRows: Array<{ label: string; value: string }> = [];
  if (spendByCustomer.size > 0) {
    topCustRows = Array.from(spendByCustomer.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 3)
      .map((c) => ({
        label: c.name.length > 20 ? `${c.name.slice(0, 19)}…` : c.name,
        value: `£${c.total.toFixed(2)}`,
      }));
  } else {
    // If no customer orders in current month, show top customer accounts
    topCustRows = customers.slice(0, 3).map((c) => ({
      label: (c.customerName || "Customer").length > 20 ? `${c.customerName!.slice(0, 19)}…` : c.customerName || "Customer",
      value: "Active",
    }));
  }

  const topCustomersCard: DashboardReportCard = {
    title: "Top Customers",
    accent: "#DC2626",
    kind: "default",
    rows: topCustRows.length > 0 ? topCustRows : [{ label: "No customers", value: "—" }],
  };

  const cards: DashboardReportCard[] = [
    statusCard,
    paymentCard,
    shippingCard,
    activitiesCard,
    topCustomersCard,
  ];

  return {
    id: "customer",
    title: "CUSTOMER ANALYTICS",
    subtitle: "Customer base, acquisition, activity & revenue overview",
    periodLabel,
    fileName: `Customer-Analytics-${currentYear}-${pad2(currentMonthIdx + 1)}.pdf`,
    reportType: "CUSTOMER ANALYTICS",
    columns: 3,
    framedSection: true,
    breakRows: true,
    glance: [
      {
        value: totalCustomers,
        label: "Total Customers",
        hint: "Customer records",
        accent: "#2563EB",
        tint: "#EAF1FE",
      },
      {
        value: newThisMonth,
        label: "New This Month",
        hint: "",
        accent: "#DC2626",
        tint: "#FDECEC",
      },
      {
        value: activeMembers,
        label: "Active Members",
        hint: `${activePercentage}% of total`,
        accent: "#16A34A",
        tint: "#E9F9EF",
      },
      {
        value: formatRevenue(totalRevenue),
        label: "Revenue",
        hint: "This month",
        accent: "#7C3AED",
        tint: "#F5F3FF",
      },
    ],
    customerMiddleSection: {
      growth: {
        title: "Customer Growth",
        subtitle: "3-month acquisition trend",
        points: growthPoints,
        maxVal: maxGrowthVal,
      },
      mix: {
        title: "Customer Mix",
        subtitle: "Current customer distribution",
        items: mixItems,
      },
    },
    sectionTitle: "Customer Data Breakdown",
    sectionSubtitle: "Customer base, acquisition, activity & revenue overview",
    cards,
  };
}
