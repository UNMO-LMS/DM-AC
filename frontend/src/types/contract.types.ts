export type YesNo = "Yes" | "No";
export type YesNoNa = "Yes" | "No" | "N/A";

export interface ContractCommercialReview {
  doneBefore?: YesNo;
  poMatch?: YesNo;
  drawingMatch?: YesNo;
  drawingSupplied?: YesNo;
  revisionNo?: string;
  partsInStock?: YesNo;
  partsInStockQuantity?: number | null;
  inspectionRequired?: YesNo;
  scrappage?: number | null;
  notes?: string;
  reviewedBy?: string;
  status?: YesNo;
  isCompleted?: YesNo;
}

export interface ContractProductionReview {
  routingRequired?: YesNo;
  routingCorrect?: YesNo;
  programmeAvailable?: YesNo;
  customerReqMet?: YesNo;
  capacityGivenLeadTime?: YesNo;
  coating?: YesNo;
  coatingRequired?: YesNo;
  testing?: YesNo;
  testingRequired?: YesNo;
  rawMaterialSize?: string;
  partsPerPiece?: number | null;
  specialTolling?: YesNo;
  toolingAvailable?: YesNo;
  subConOperationsRequired?: YesNo;
  operationsNotes?: string;
  timescaleDelivery?: YesNo;
  routingDetails?: string;
  programmeDetails?: string;
  customerReqDetails?: string;
  capacityDetails?: string;
  coatingType?: string;
  testingDetails?: string;
  specialToolingDetails?: string;
  subConDetails?: string;
  deliveryTimescaleDetails?: string;
  coatingSupplierId?: number | null;
  subConSupplierId?: number | null;
  notes?: string;
  reviewedBy?: string;
  status?: YesNo;
  isCompleted?: YesNo;
}

export interface ContractQualityReview {
  additionalDocs?: YesNo;
  additionalSpecs?: YesNo;
  additionalDocsDetails?: string;
  docsReceived?: YesNo;
  equipmentAvailable?: YesNo;
  inspectionReportRequired?: YesNo;
  inspectionRequired?: string;
  require100Inspection?: string;
  platingCoatingSpecs?: string;
  platingCoatingSpecsRequired?: YesNoNa;
  testingCaptured?: string;
  testingSpecsRequired?: YesNoNa;
  coatingsCaptured?: string;
  riskFlag?: YesNo;
  markingDetails?: string;
  notes?: string;
  reviewedBy?: string;
  status?: YesNo;
  isCompleted?: YesNo;
}

export interface ContractSupplyChainReview {
  supplierAvailable?: YesNo;
  costVerified?: YesNo;
  logisticsClear?: YesNo;
  supplyLeadTime?: string;
  contractsCheck?: YesNo;
  inventoryBuffer?: string;
  itemCodesOk?: YesNo;
  warehouseAvailable?: YesNo;
  materialAvailableFromStock?: YesNo;
  approvedSuppliersAvailable?: YesNo;
  quotationsReceived?: YesNo;
  notes?: string;
  reviewedBy?: string;
  status?: YesNo;
  isCompleted?: YesNo;
}

export type ContractSectionWorkflowStatus = "pending" | "approved" | "rejected" | "on_hold";

export interface ContractSectionProgressItem {
  key: "commercial" | "production" | "quality" | "supply_chain" | "final_approval";
  label: string;
  status: ContractSectionWorkflowStatus;
  reviewedBy?: string | null;
}

export interface ContractSectionProgress {
  completed: number;
  total: number;
  sections: ContractSectionProgressItem[];
}

export type ContractQuotationContext = {
  quotationId: number | null;
  quotationNumber: string | null;
  quotationStatus: string | null;
  isRejected: boolean;
  isReadOnly: boolean;
};

export interface Contract {
  id: number;
  contractNo: string;
  customerName: string;
  partNo?: string | null;
  /** Catalog cover path (image or PDF) for Part No column. */
  partCoverPath?: string | null;
  partCatalogItemId?: number | null;
  orderNo?: string | null;
  quotationId?: number | null;
  quotation_id?: number | null;
  salesOrderId?: number | null;
  sales_order_id?: number | null;
  salesOrderItemId?: number | null;
  sales_order_item_id?: number | null;
  has_customer_po?: YesNo;
  customer_rfq?: string | null;
  sectionWorkflowStates?: Record<string, ContractSectionWorkflowStatus> | null;
  section_workflow_states?: Record<string, ContractSectionWorkflowStatus> | null;
  quotationContext?: ContractQuotationContext;
  date?: string | null;
  supplementaryInfo?: string | null;
  finalApprovalDate?: string | null;
  approvedBy?: string | null;
  cancellation?: YesNo;
  status?: string;
  createdAt?: string;
  attachments?: string[];
  productionReview?: ContractProductionReview;
  cr_template_version_id?: number | null;
  commercial_dynamic_responses?: Record<string, any>;
  production_dynamic_responses?: Record<string, any>;
  quality_dynamic_responses?: Record<string, any>;
  supply_chain_dynamic_responses?: Record<string, any>;
  cr_custom_schema?: any;
  is_completed?: boolean;
  sectionProgress?: ContractSectionProgress;
}

export interface ContractDetailResponse {
  contract: Contract;
  reviews: {
    commercial: ContractCommercialReview;
    production: ContractProductionReview;
    quality: ContractQualityReview;
    supplyChain: ContractSupplyChainReview;
  };
}

export interface ContractPayload {
  customerId?: number;
  customerName: string;
  partNo?: string;
  orderNo?: string;
  quotationId?: number | null;
  salesOrderId?: number | null;
  salesOrderItemId?: number | null;
  has_customer_po?: YesNo;
  customer_rfq?: string | null;
  sectionWorkflowStates?: Record<string, ContractSectionWorkflowStatus> | null;
  date?: string;
  supplementaryInfo?: string;
  finalApprovalDate?: string;
  approvedBy?: string;
  cancellation?: YesNo;
  status?: string;
  attachments?: string[];
  commercial?: ContractCommercialReview;
  production?: ContractProductionReview;
  quality?: ContractQualityReview;
  supplyChain?: ContractSupplyChainReview;
  cr_template_version_id?: number | null;
  commercial_dynamic_responses?: Record<string, any>;
  production_dynamic_responses?: Record<string, any>;
  quality_dynamic_responses?: Record<string, any>;
  supply_chain_dynamic_responses?: Record<string, any>;
  cr_custom_schema?: any;
  is_completed?: boolean;
  sectionProgress?: ContractSectionProgress;
}

export const emptyCommercialReview = (): ContractCommercialReview => ({
  doneBefore: "No",
  poMatch: "No",
  drawingMatch: "No",
  drawingSupplied: "No",
  partsInStock: "No",
  inspectionRequired: "No",
  status: "No",
});

export const emptyProductionReview = (): ContractProductionReview => ({
  routingRequired: "No",
  routingCorrect: "No",
  programmeAvailable: "No",
  customerReqMet: "No",
  capacityGivenLeadTime: "No",
  coating: "No",
  coatingRequired: "No",
  testing: "No",
  testingRequired: "No",
  specialTolling: "No",
  toolingAvailable: "No",
  subConOperationsRequired: "No",
  timescaleDelivery: "No",
  status: "No",
});

export const emptyQualityReview = (): ContractQualityReview => ({
  additionalDocs: "No",
  additionalSpecs: "No",
  docsReceived: "No",
  equipmentAvailable: "No",
  inspectionReportRequired: "No",
  platingCoatingSpecsRequired: "N/A",
  testingSpecsRequired: "N/A",
  riskFlag: "No",
  status: "No",
});

export const emptySupplyChainReview = (): ContractSupplyChainReview => ({
  supplierAvailable: "No",
  costVerified: "No",
  logisticsClear: "No",
  contractsCheck: "No",
  itemCodesOk: "No",
  warehouseAvailable: "No",
  materialAvailableFromStock: "No",
  approvedSuppliersAvailable: "No",
  quotationsReceived: "No",
  status: "No",
});
