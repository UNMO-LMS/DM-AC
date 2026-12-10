export type DrawingExtraction = {
  partNumber: string | null;
  title: string | null;
  revision: string | null;
  customer: string | null;
  materialFamily: string | null;
  materialGrade: string | null;
  specificationSummary: string | null;
  surfaceFinish: string | null;
  generalTolerance: string | null;
  scale: string | null;
  units: string | null;
  dimensions: { label: string; value: string; tolerance?: string | null }[];
  threads: { spec: string; type: "internal" | "external" | "unknown" }[];
  notes: string[];
  hasBomOnDrawing: boolean;
  hasRoutingOnDrawing: boolean;
  confidence: number;
  missingFields: string[];
  source: "text" | "ocr" | "vision" | "hybrid";
};

export type EstimateBomLine = {
  name: string;
  qtyPerUnit: number;
  unitPrice: number;
  isMaterial?: boolean;
  includeCost?: boolean;
};

export type EstimateRoutingOp = {
  operationName: string;
  machineType?: string | null;
  setupTimeMinutes: number;
  runtimePerUnitMinutes: number;
  hourlyCostPerHour: number;
  firstOffRequired?: boolean;
  firstOffDurationMinutes?: number;
  firstOffCost?: number;
  isSubcontracted?: boolean;
};

export type EstimateCostResult = {
  quantity: number;
  setupCost: number;
  firstOffCost: number;
  unitRuntimeCost: number;
  unitBomCost: number;
  totalCost: number;
  bomCost: number;
  routingCost: number;
};

export type EstimationChatMessage = {
  role: string;
  content: string;
  at?: string;
};

export type EstimationSession = {
  id: number;
  fileName: string | null;
  fileMime: string | null;
  fileSize: number | null;
  fileUrl: string | null;
  itemName: string | null;
  specification: string | null;
  quantity: number;
  material: string | null;
  grade: string | null;
  extraction: DrawingExtraction | null;
  extractionConfirmed: boolean;
  confirmedFields: Record<string, unknown> | null;
  proposedBom: EstimateBomLine[];
  proposedRouting: EstimateRoutingOp[];
  costResult: EstimateCostResult | null;
  chatMessages: EstimationChatMessage[];
  status: string;
  createdAt?: string;
  updatedAt?: string;
};

export type EstimationApiEnvelope<T> = {
  ok: boolean;
  data?: T;
  message?: string;
  reply?: string;
  cost?: EstimateCostResult;
  missing?: { field: string; reason: string }[];
};
