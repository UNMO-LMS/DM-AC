/**
 * Shared types for the Vendors module — sibling to `customer.types.ts`.
 *
 * NOTE: unlike Customers, the backend has no `/api/vendors/dashboard-stats`
 * endpoint (and the Vendor table has no status/revenue columns). The dashboard
 * stats below are therefore derived CLIENT-SIDE in `useVendors` from the vendor
 * list. If a real stats endpoint is added later, swap the derivation for a fetch.
 */

/** A vendor record as returned by `GET /api/vendors`. */
export interface Vendor {
  id: number;
  vendorCode?: string;
  vendorName: string;
  pointOfContact?: string | null;
  pointsOfContact?: string | null;
  phoneNo?: string | null;
  emailAddress?: string | null;
  shippingMethod?: string | null;
  address?: string | null;
  shippingAddress?: string | null;
  billingAddress?: string | null;
  paymentTerms?: string | null;
  status?: string | null;
  ndaGrandfathered?: boolean;
  nda_grandfathered?: boolean;
  ndaStatus?: string | null;
  nda_status?: string | null;
  ndaApprovedAt?: string | null;
  speciality?: string | null;
  attachments?: string | null;
  leadTimeDays?: number | null;
  lead_time_days?: number | null;
  notes?: string | null;
  profilePicture?: string;
  tags?: string | null;
  vendorTags?: { id: number; label: string; color: string }[];
  creditLimit?: number | null;
  xeroLinked?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

/* ----------------------------- Dashboard stats ---------------------------- */

export interface VendorKpis {
  totalVendors: number;
  newThisMonth: number;
  specialities: number;
  avgLeadTime: number;
}

export interface VendorKpiChanges {
  totalVendors: string;
  newThisMonth: string;
  specialities: string;
  avgLeadTime: string;
}

export interface VendorSparklines {
  totalVendors: { value: number }[];
  newThisMonth: { value: number }[];
  specialities: { value: number }[];
  avgLeadTime: { value: number }[];
}

/** One slice of the segmentation donut (by speciality). */
export interface SegmentationSlice {
  name: string;
  value: number;
}

/** One point on the 12-month "vendors added" line chart. */
export interface GrowthPoint {
  name: string;
  added: number;
}

export interface TopVendor {
  id?: number | string;
  name: string;
  subtitle?: string;
  value: string;
  rankChange?: number;
}

/** Activity feed item. `details` carries the vendor name (sidebar maps it). */
export interface RecentActivity {
  action: string;
  details: string;
  time: string;
  type?: string;
  vendorId?: number;
}

export interface TodayStats {
  newVendors: number;
  updatedToday: number;
  totalSpecialities: number;
}

export interface VendorDashboardStats {
  kpis: VendorKpis;
  kpiChanges: VendorKpiChanges;
  sparklines: VendorSparklines;
  segmentation: SegmentationSlice[];
  topVendors: TopVendor[];
  growthChart: GrowthPoint[];
  recentActivity: RecentActivity[];
  todayStats?: TodayStats;
}

/* --------------------------- API envelope types --------------------------- */

export interface VendorsListResponse {
  ok: boolean;
  message?: string;
  vendors: Vendor[];
}
