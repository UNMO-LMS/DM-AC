/**
 * Shared types for the Customers module.
 *
 * Keep ALL customer entity + API response shapes here so pages, hooks and
 * services import from a single source of truth. When you add a new module
 * (Jobs, Sales Orders, ...) create a sibling file, e.g. `job.types.ts`.
 */

/** A customer record as returned by `GET /api/customers`. */
export interface Customer {
  id: number;
  customerCode?: string;
  customerName: string;
  company?: string | null;
  phoneNo?: string | null;
  emailAddress?: string | null;
  shippingMethod?: string | null;
  address?: string | null;
  billingAddress?: string | null;
  shippingAddress?: string | null;
  paymentTerms?: string | null;
  notes?: string | null;
  status?: string | null;
  industry?: string | null;
  currencyCode?: string | null;
  customerTier?: string | null;
  profilePicture?: string | null;
  creditLimit?: number | null;
  pointsOfContact?: string | null;
  attachments?: string | null;
  createdAt?: string;
  updatedAt?: string;
  totalPurchaseAmount?: number;
}

/** The authenticated user (from `GET /api/dashboard-data`). */
export interface DashboardUser {
  id: number;
  fullName?: string;
  email?: string;
  role?: string;
  [key: string]: unknown;
}

/* ----------------------------- Dashboard stats ---------------------------- */

export interface CustomerKpis {
  totalCustomers: number;
  newThisMonth: number;
  activeMembers: number;
  totalRevenue: number | string;
  activePercentage: number;
}

/** One slice of the segmentation donut. */
export interface SegmentationSlice {
  name: string;
  value: number;
}

/** One point on the 12-month growth line chart. */
export interface GrowthPoint {
  name: string;
  new: number;
  returning: number;
}

export interface TopCustomer {
  id?: number | string;
  name: string;
  industry?: string;
  company?: string;
  amount: string;
  rankChange?: number;
}

/** Activity feed item. NOTE: the API field is `details`, not `company`. */
export interface RecentActivity {
  action: string;
  details: string;
  time: string;
  type?: string;
  customerId?: number;
}

export interface TodayStats {
  newCustomers: number;
  activeNow: number;
  ordersPlaced: number;
}

export interface KpiChanges {
  totalCustomers: string;
  newThisMonth: string;
  activeMembers: string;
  totalRevenue: string;
}

export interface Sparklines {
  totalCustomers: { value: number }[];
  newThisMonth: { value: number }[];
  activeMembers: { value: number }[];
  totalRevenue: { value: number }[];
}

/** The full `data` object from `GET /api/customers/dashboard-stats`. */
export interface CustomerDashboardStats {
  kpis: CustomerKpis;
  kpiChanges: KpiChanges;
  sparklines: Sparklines;
  segmentation: SegmentationSlice[];
  topCustomers: TopCustomer[];
  growthChart: GrowthPoint[];
  recentActivity: RecentActivity[];
  todayStats?: TodayStats;
}

/* --------------------------- API envelope types --------------------------- */

export interface DashboardStatsResponse {
  ok: boolean;
  message?: string;
  data: CustomerDashboardStats;
}

export interface CustomersListResponse {
  ok: boolean;
  message?: string;
  customers: Customer[];
}
