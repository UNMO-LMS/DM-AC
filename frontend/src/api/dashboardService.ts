import { api } from "../lib/api";
import { downloadBlobFromApi } from "../lib/downloadBlob";
import { startOfThisMonthLondon, todayLondon } from "../lib/salesOrderReportDates";

export interface DashboardMonthly {
  name: string;
  ym: string;
  sales: number;
  quoted: number;
  purchase: number;
}

export interface DashboardOverview {
  ok: boolean;
  kpis: {
    totalCustomers: number;
    totalQuotations: number;
    totalSalesOrders: number;
    totalPurchaseOrders: number;
    activeJobs: number;
    inventoryValue: number;
    deltas: Record<string, string>;
    sparks: Record<string, { value: number }[]>;
  };
  monthly: DashboardMonthly[];
  poReview: { rows: { label: string; value: number }[]; totalCount: number; totalValue: number };
  poReviewByRange: {
    week: { rows: { label: string; value: number }[]; totalCount: number; totalValue: number };
    month: { rows: { label: string; value: number }[]; totalCount: number; totalValue: number };
    year: { rows: { label: string; value: number }[]; totalCount: number; totalValue: number };
  };
  machineStatus: {
    rows: { name: string; value: number; color?: string }[];
    total: number;
    runningCount?: number;
    stoppedCount?: number;
    maintenanceCount?: number;
    idleCount?: number;
  };
  arrivingItems: {
    item: string;
    vendor: string;
    po: string;
    date: string;
    qty: number;
    status: string;
    itemId?: number | null;
    poId?: number | null;
    vendorId?: number | null;
  }[];
  recentSalesOrders: {
    id?: number;
    customerId?: number | null;
    po: string;
    customer: string;
    date: string;
    amount: string | number;
    status: string;
  }[];
  todayTasks: { id?: number; title: string; time: string | null; status: string; type?: string }[];
  activities: {
    title: string;
    detail: string;
    time: string;
    recordType?: string;
    recordId?: number;
    href?: string | null;
  }[];
  pending: {
    quotations: number;
    rfqs: number;
    pos: number;
    so: number;
    lowStock: number;
    overdueJobs: number;
  };
  feedbackSummary?: {
    averageRating: number;
    totalResponses: number;
    positiveRating: number;
    neutralRating: number;
    negativeRating: number;
    totalResponseCount: number;
    totalResponsesDeltaText?: string;
    distribution: { label: string; value: number; color: string }[];
  };
}

export interface FeedbackSubmissionItem {
  orderId: number;
  submittedAt: string;
  ip?: string;
  userAgent?: string;
  payload: {
    name?: string;
    email?: string;
    position?: string;
    company?: string;
    comments?: string;
    ratings?: Record<string, string | number>;
  };
}

export interface DashboardSearchResult {
  id: number;
  title: string;
  subtitle: string;
  status: string;
  href: string;
  itemImage?: string | null;
  item?: {
    id: number;
    itemImage?: string | null;
    attachments?: string[] | null;
  } | null;
}

export interface DashboardSearchGroup {
  type: string;
  label: string;
  results: DashboardSearchResult[];
}

export interface DashboardSearchResponse {
  ok: boolean;
  query?: string;
  groups: DashboardSearchGroup[];
}

export const dashboardService = {
  async overview(feedbackPeriod?: string): Promise<DashboardOverview> {
    const params = feedbackPeriod ? { feedbackPeriod } : undefined;
    const res = await api.get<DashboardOverview>("/api/dashboard/overview", { params });
    return res.data;
  },

  async search(q: string): Promise<DashboardSearchResponse> {
    const res = await api.get<DashboardSearchResponse>("/api/dashboard/search", {
      params: { q },
    });
    return res.data;
  },

  async getFeedbackSubmissions(): Promise<{ ok: boolean; submissions: FeedbackSubmissionItem[] }> {
    const res = await api.get<{ ok: boolean; submissions: FeedbackSubmissionItem[] }>("/api/dashboard/feedback-submissions");
    return res.data;
  },

  downloadExecutiveReport: async (startDate?: string, endDate?: string) => {
    const start = startDate || startOfThisMonthLondon();
    const end = endDate || todayLondon();
    const qs = new URLSearchParams({ start_date: start, end_date: end });
    const filename = `Executive-Dashboard_${start}_to_${end}.pdf`;
    await downloadBlobFromApi(`/api/dashboard/report.pdf?${qs.toString()}`, filename);
  },
};
