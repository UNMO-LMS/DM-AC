/** Shared shape for every dashboard PDF. Pages swap copy and figures; the sheet stays the same. */

export type DashboardReportRow = {
  label: string;
  value: string;
  /** Optional third column, such as a date range. */
  detail?: string;
  /** Optional extra column or shift label */
  extra?: string;
};

export type DashboardReportGlance = {
  value: string | number;
  label: string;
  hint: string;
  /** Top border colour. */
  accent: string;
  /** Card fill. */
  tint: string;
};

export type DashboardReportCardKind = "default" | "grid2" | "grid3" | "attendance" | "weekMatrix" | "progressBar";

export type CustomerGrowthPoint = {
  month: string;
  newCount: number;
  returningCount: number;
};

export type CustomerMixItem = {
  name: string;
  color: string;
  percentage: string;
};

export type CustomerMiddleSection = {
  growth: {
    title: string;
    subtitle: string;
    points: CustomerGrowthPoint[];
    maxVal?: number;
  };
  mix: {
    title: string;
    subtitle: string;
    items: CustomerMixItem[];
  };
};

export type VendorGrowthPoint = {
  month: string;
  count: number;
};

export type VendorMiddleSection = {
  growth: {
    title: string;
    subtitle: string;
    points: VendorGrowthPoint[];
    maxVal?: number;
  };
  mix: {
    title: string;
    subtitle: string;
    items: Array<{ name: string; color: string; percentage: string }>;
  };
};

export type QuotationTrendPoint = {
  month: string;
  created: number;
  approved: number;
  won: number;
};

export type QuotationFunnelItem = {
  name: string;
  count: number;
  color: string;
};

export type QuotationMiddleSection = {
  trend: {
    title: string;
    subtitle: string;
    points: QuotationTrendPoint[];
    maxVal?: number;
  };
  funnel: {
    title: string;
    subtitle: string;
    items: QuotationFunnelItem[];
  };
};

export type SalesOrderTrendPoint = {
  month: string;
  created: number;
  completed: number;
  inProgress: number;
};

export type FulfillmentFunnelItem = {
  name: string;
  pct: string;
  color: string;
};

export type SalesOrderMiddleSection = {
  trend: {
    title: string;
    subtitle: string;
    points: SalesOrderTrendPoint[];
    maxVal?: number;
  };
  funnel: {
    title: string;
    subtitle: string;
    items: FulfillmentFunnelItem[];
  };
};

export type RfqTrendPoint = {
  month: string;
  created: number;
  sent: number;
  answered: number;
};

export type RfqPipelineItem = {
  name: string;
  pct: string;
  color: string;
};

export type RfqMiddleSection = {
  trend: {
    title: string;
    subtitle: string;
    points: RfqTrendPoint[];
    maxVal?: number;
  };
  pipeline: {
    title: string;
    subtitle: string;
    items: RfqPipelineItem[];
  };
};

export type PurchaseOrderTrendPoint = {
  month: string;
  created: number;
  received: number;
  ordered: number;
};

export type PurchaseOrderFunnelItem = {
  name: string;
  pct: string;
  color: string;
};

export type PurchaseOrderMiddleSection = {
  trend: {
    title: string;
    subtitle: string;
    points: PurchaseOrderTrendPoint[];
    maxVal?: number;
  };
  funnel: {
    title: string;
    subtitle: string;
    items: PurchaseOrderFunnelItem[];
  };
};

export type DashboardReportWeekMatrixRow = {
  period: string; // "Week 1-2"
  items: Array<{ name: string; value: number | string }>;
};

export type DashboardReportCard = {
  title: string;
  /** Left border colour. */
  accent: string;
  rows: DashboardReportRow[];
  kind?: DashboardReportCardKind;
  matrixRows?: DashboardReportWeekMatrixRow[];
  span?: number;
};

export type EmployeeWorkingHoursSeries = {
  name: string;
  color: string;
  hours: number[]; // e.g. [176, 125, 190, 123] for Week 1..4
};

export type DashboardReportChart = {
  title: string;
  subtitle: string;
  weeks: string[]; // ["Week1", "Week2", "Week3", "Week4"]
  yTicks: number[]; // [0, 50, 100, 150, 200]
  series: EmployeeWorkingHoursSeries[];
  tooltip?: {
    weekIndex: number;
    items: Array<{ initial: string; value: string; color: string }>;
  };
};

export type GoodsReceiptMiddleSection = {
  qualityBreakdown: {
    title: string;
    subtitle: string;
    rows: DashboardReportRow[];
  };
  vendorVolume: {
    title: string;
    subtitle: string;
    rows: DashboardReportRow[];
  };
};

export type ProductionMachineAddedPoint = {
  day: number;
  count: number;
};

export type ProductionMachineStatusItem = {
  label: string;
  percentage: number;
  color: string;
};

export type ProductionOutputRow = {
  machine: string;
  operationalState: string;
  job: string;
  operatorId: string;
  target: number | string;
  goodParts: number | string;
  actualCycle: string;
  plannedCycle: string;
  targetAttainment: string;
};

export type ProductionScrapRow = {
  job: string;
  totalProduced: number | string;
  goodParts: number | string;
  scrapQuantity: number | string;
  scrapReasonCode: string;
  netYield: string;
};

export type ProductionToolingRow = {
  job: string;
  bomToolRequired: string;
  toolAssigned: string;
  barcodeId: string;
  cyclesUsed: string;
  toolStatus: string;
  returnStatus: string;
};

export type ProductionExceptionRow = {
  priority: string;
  machine: string;
  exception: string;
  recommendedFollowUp: string;
  owner: string;
};

export type ProductionReportData = {
  machineAdded: {
    monthName: string;
    points: ProductionMachineAddedPoint[];
    maxVal?: number;
    days?: number[];
  };
  machineStatus: {
    totalJobs: number;
    items: ProductionMachineStatusItem[];
  };
  outputTable: {
    title: string;
    rows: ProductionOutputRow[];
  };
  scrapTable: {
    title: string;
    rows: ProductionScrapRow[];
  };
  toolingTable: {
    title: string;
    rows: ProductionToolingRow[];
  };
  exceptionsTable: {
    title: string;
    rows: ProductionExceptionRow[];
  };
};

export type DashboardReport = {
  id: string;
  title: string;
  subtitle: string;
  /** Shown beside “REPORT PERIOD”, e.g. 01 OCT – 31 OCT 2026. */
  periodLabel: string;
  fileName: string;
  glance: DashboardReportGlance[];
  sectionTitle: string;
  sectionSubtitle: string;
  cards: DashboardReportCard[];
  /** Optional custom chart rendered above or within breakdown */
  chart?: DashboardReportChart;
  /** Optional middle section (e.g. Customer Growth & Customer Mix) */
  customerMiddleSection?: CustomerMiddleSection;
  /** Optional vendor middle section (Vendors Growth & Vendor Mix) */
  vendorMiddleSection?: VendorMiddleSection;
  /** Optional quotation middle section (Quotation Trend & Conversion Funnel) */
  quotationMiddleSection?: QuotationMiddleSection;
  /** Optional sales order middle section (Sales Order Trend & Fulfillment Funnel) */
  salesOrderMiddleSection?: SalesOrderMiddleSection;
  /** Optional RFQ middle section (RFQ Trend & RFQ Pipeline) */
  rfqMiddleSection?: RfqMiddleSection;
  /** Optional Purchase Order middle section (Purchase Order Trend & Receiving Funnel) */
  purchaseOrderMiddleSection?: PurchaseOrderMiddleSection;
  /** Optional Goods Receipt middle section (Quality Breakdown & Vendor Volume) */
  goodsReceiptMiddleSection?: GoodsReceiptMiddleSection;
  /** Optional production / scheduling report data */
  productionData?: ProductionReportData;
  /** Cards per row. */
  columns?: 2 | 3;
  /** When set, lines that do not fit continue on the next page. */
  breakRows?: boolean;
  /** White panel with a red top edge around the breakdown. */
  framedSection?: boolean;
  /** Optional nested sections when combining multiple analytics into a single master report */
  sections?: DashboardReport[];
  reportType?: string;
  /** Longer period line inside the breakdown, e.g. 01 Sep 2026 – 30 Sep 2026. */
  periodDetail?: string;
};

export type DashboardReportLoader = () => Promise<DashboardReport>;
