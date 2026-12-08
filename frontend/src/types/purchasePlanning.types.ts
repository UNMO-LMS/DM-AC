export type DemandSourceType = "buy" | "make" | "subcontract" | "free_issue";
export type ProcurementAction = "purchase" | "manufacture";
export type PlanningFilter = "all" | "purchase" | "manufacture" | "batchable" | "shortfall";

export interface LinkedSalesOrderDemand {
  soId: number;
  soNumber: string;
  jobId: number;
  jobNumber: string | null;
  requiredQty: number;
  requiredByDate: string | null;
  needsManualReview?: boolean;
}

export interface DemandLine {
  itemId: number;
  itemName: string;
  itemSubtitle: string | null;
  itemImage: string | null;
  itemType: string | null;
  procurementAction: ProcurementAction;
  sourceType: DemandSourceType;
  unitCost: number;
  totalRequiredQty: number;
  onHandQty: number;
  reservedQty: number;
  incomingQty: number;
  netRequiredQty: number;
  linkedSalesOrders: LinkedSalesOrderDemand[];
  isBatchable: boolean;
  needsManualReview: boolean;
  agentInsight: string;
}

export interface DemandAggregationStats {
  totalNetValue: number;
  batchableCount: number;
  freeIssuePendingCount: number;
  subcontractedJobCount: number;
  batchWindowDays: number;
  buyMaterialCount: number;
  makeMaterialCount: number;
  coveredCount: number;
  shortfallCount: number;
}

export interface DemandAggregationResponse {
  ok: boolean;
  demandLines: DemandLine[];
  stats: DemandAggregationStats;
  agentSummary: string;
}
