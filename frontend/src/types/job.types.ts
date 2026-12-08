export type JobExportStatus = "Pending" | "In Progress" | "Completed";
export type JobTypeFilter = "all" | "production" | "operations";
export type JobStatusFilter =
  | "all"
  | "pending"
  | "in-progress"
  | "on-hold"
  | "completed"
  | "cancelled";

/** Material sourcing taxonomy — drives Job detail tags/UI (Plan A). */
export type JobSourceType =
  | "reserved"
  | "free_issue"
  | "reserved_partial"
  | "subcontract_full"
  | "standard_manufacture";

export interface JobOperationSummary {
  id: number;
  operation_name?: string;
  sequence?: number;
  status?: string;
  due_date?: string | null;
  active_tool_breakage_block?: any;
  active_machine_issue?: any;
}

export interface JobListItem {
  id: number;
  job_number?: string | null;
  status?: string;
  due_date?: string | null;
  ordered_qty?: number;
  produced_qty?: number;
  shipped_qty?: number;
  /** ISO timestamp when finished goods were shipped (SO → Shipped). */
  inventory_shipped_at?: string | null;
  /** ISO timestamp when finished goods were reserved for the sales order. */
  inventory_reserved_at?: string | null;
  job_notes?: string | null;
  created_at?: string;
  updated_at?: string;
  job_type?: "Production" | "Scheduling";
  is_fully_subcontracted?: boolean;
  resources_allocated?: boolean;
  export_job_status?: JobExportStatus;
  export_job_type?: string;
  is_item_subcontracted?: boolean;
  /** True when SO line has a supporting document (Manual pricing mode). */
  item_has_manual_document?: boolean;
  quotation_type?: string | null;
  pricing_mode?: string | null;
  operation_name?: string;
  operation_sequence?: number;
  parent_job_id?: number | null;
  is_operation?: boolean;
  operation_jobs?: JobOperationSummary[];
  operation_jobs_count?: number;
  item_title?: string | null;
  item_subtitle?: string | null;
  item_code?: string | null;
  item_cost?: number;
  item_price?: number;
  item_quantity?: number;
  customer_name?: string | null;
  customer_id?: number | null;
  customer_profile_picture?: string | null;
  sales_order_number?: string | null;
  sales_order_id?: number | null;
  is_blank_so?: boolean;
  production_due_date?: string | null;
  sourceType?: JobSourceType | string | null;
  subcontractMaterialProvided?: boolean | null;
  freeIssueExpectedDate?: string | null;
  freeIssueReceivedDate?: string | null;
  item_free_issue?: boolean;
  fulfillment_mode?: string | null;
  reserve_qty?: number;
  job_origin?: "sales_order" | "stock" | string | null;
  is_stock_job?: boolean;
  catalog_item_id?: number | null;
  catalog_item?: {
    id?: number;
    itemName?: string | null;
    itemSubtitle?: string | null;
  } | null;
}

export interface JobComponentBreakdown {
  componentItemId: number;
  componentItemName: string;
  requiredQuantity: number;
  availableQuantity: number;
  shortage: number;
  isAvailable: boolean;
  unitOfMeasure?: string | null;
  componentPrice?: number;
  incomingQuantity?: number;
  itemCategory?: string | null;
  /** Inventory v2 catalog category (Raw Material, Tooling, etc.). */
  inventoryCategory?: string | null;
  /** v2 size row → group parent catalog id for navigation */
  parentItemId?: number | null;
  isAllocated?: boolean;
  allocatedQuantity?: number;
  itemImage?: string | null;
  /** Customer free-issue GRN qty received for this sales order line */
  freeIssueGrnReceivedQty?: number;
  freeIssueGrnRemainingQty?: number;
  /** Unallocated qty on received Blank PO GRN batches */
  blankPoGrnRemainingQty?: number;
  /** Qty already received on Blank PO GRNs for this component */
  blankPoGrnReceivedQty?: number;
  /** Destroyed qty not yet covered by a Blank PO */
  pendingBlankPoQty?: number;
  /** Qty on an open Blank PO not yet received */
  openBlankPoQty?: number;
  /** Warehouse batches + on-hand available to Assign (excludes customer GRN-FREE / Blank PO pools) */
  warehouseAvailableQty?: number;
  /** Replacement received on Blank PO GRN, awaiting admin allocation */
  replacementReceivedPendingAllocation?: number;
  /** Unallocated customer-owned stock in GRN-FREE + Blank PO GRN pools */
  extraMaterialPoolQty?: number;
  customerOwnedGrnPool?: CustomerOwnedGrnPoolLine[];
  availabilitySource?: "customer_free_issue_grn" | "warehouse";
}

export interface CustomerOwnedGrnPoolLine {
  grnId: number;
  grnNumber: string;
  grnItemId: number;
  itemId: number;
  receivedQty: number;
  remainingQty: number;
  source: "customer_free_issue" | "blank_po_replacement";
  poNumber: string | null;
  poId: number | null;
}

export type ComponentConditionReplacementStatus =
  | "no_replacement"
  | "reserve_covered"
  | "po_pending"
  | "po_linked"
  | "po_received"
  | "resolved"
  | "awaiting_po";

export interface JobComponentConditionHistoryEntry {
  id: number;
  itemId: number;
  itemName: string;
  conditionType: "reusable" | "destroyed";
  quantity: number;
  notes: string | null;
  replacementResolved?: boolean;
  replacementPoNumber?: string | null;
  replacementPoId?: number | null;
  operationContinued?: boolean;
  operationHalted?: boolean;
  replacementStatus?: ComponentConditionReplacementStatus;
  createdAt: string;
}

export interface JobComponentConditionSummary {
  componentItemId: number;
  componentItemName: string;
  breakageReusableEligible?: boolean;
  isReusableEligible?: boolean;
  tooling_regrindable?: boolean;
  consumables_reorderable?: boolean;
  inventoryCategory?: string | null;
  allocatedOnJob?: number;
  returnedReusable: number;
  destroyed: number;
  remainingOnJob: number;
  pendingBlankPoQty?: number;
  optionalBlankPoQty?: number;
  openBlankPoQty?: number;
  linkedBlankPoNumber?: string | null;
  linkedBlankPoId?: number | null;
  blankPoGrnRemainingQty?: number;
  extraMaterialPoolQty?: number;
  replacementAllocatableQty?: number;
  customerOwnedGrnPool?: CustomerOwnedGrnPoolLine[];
  warehouseRemainingOnJob?: number;
  customerRemainingOnJob?: number;
}

export type FreeIssueAllocationEventType =
  | "initial_grn_received"
  | "allocated_to_job"
  | "destroyed"
  | "blank_po_raised"
  | "blank_po_received"
  | "replacement_allocated"
  | "returned_reusable"
  | "no_replacement_required";

export interface FreeIssueAllocationEvent {
  id: string;
  type: FreeIssueAllocationEventType;
  itemId: number;
  itemName: string;
  quantity: number;
  occurredAt: string;
  title: string;
  detail?: string | null;
  grnNumber?: string | null;
  grnId?: number | null;
  poNumber?: string | null;
  poId?: number | null;
}

export interface FreeIssueComponentTracker {
  componentItemId: number;
  componentItemName: string;
  requiredQty: number;
  customerGrnReceived: number;
  customerGrnPoolRemaining: number;
  blankPoGrnRemaining: number;
  blankPoGrnReceived: number;
  allocatedOnJob: number;
  destroyed: number;
  pendingBlankPoQty: number;
  replacementReceivedPending: number;
  events: FreeIssueAllocationEvent[];
}

export interface FreeIssueAllocationTracker {
  jobId: number;
  jobNumber?: string | null;
  customerName?: string | null;
  salesOrderItemId: number;
  components: FreeIssueComponentTracker[];
  timeline: FreeIssueAllocationEvent[];
}

export interface JobMaterialAllocation {
  id?: number;
  itemId?: number;
  grnItemId?: number | null;
  quantityAllocated?: number;
  originalQuantityAllocated?: number;
  quantityReused?: number;
  quantityDestroyed?: number;
  quantity?: number;
  grnNumber?: string;
  inventoryName?: string;
  poNumber?: string;
  receivedAt?: string;
  item?: {
    id?: number;
    itemName?: string;
    inventory_category?: string | null;
    inventoryCategory?: string | null;
    [key: string]: any;
  };
  grnItem?: {
    id?: number;
    itemDescription?: string;
    itemNumber?: string;
    goodsReceipt?: {
      grnNumber?: string;
      createdAt?: string;
      receivedDate?: string;
      jobId?: number | null;
      purchaseOrder?: {
        poNumber?: string;
        po_number?: string;
        salesOrderItemJobId?: number | null;
        sales_order_item_job_id?: number | null;
      };
    };
  };
}

export interface JobRoutingOperation {
  id: number;
  sequence?: number;
  name?: string;
  machine_type?: string;
  machine_work_category_name?: string | null;
  setup_time?: number;
  runtime_per_unit?: number;
  hourly_cost_per_hour?: number | null;
  notes?: string | null;
  is_subcontracted?: boolean;
  vendor_id?: number | null;
  expected_lead_time_days?: number | null;
  expectedLeadTimeDays?: number | null;
  first_off_required?: boolean;
  first_off_duration_minutes?: number;
  first_off_cost?: number;
}

export interface JobOperationJob {
  id: number;
  assignment_id?: number | null;
  operation_name?: string;
  sequence?: number;
  status?: string;
  scheduling_status?: string;
  display_status?: string;
  is_assigned?: boolean;
  is_fully_subcontracted?: boolean;
  vendor_id?: number | null;
  due_date?: string | null;
  machine_type?: string | null;
  machine_name?: string | null;
  machine_work_category_id?: number | null;
  machine_work_category_name?: string | null;
  display_resource?: string | null;
  shop_floor_started?: boolean;
  setup_time_minutes?: number | null;
  runtime_minutes?: number | null;
  setup_elapsed_seconds?: number;
  runtime_elapsed_seconds?: number;
  timer_phase?: "setup" | "runtime" | null;
  setup_completed?: boolean;
  actual_setup_minutes?: number | null;
  actual_runtime_minutes?: number | null;
  first_off_required?: boolean;
  first_off_status?: string;
  first_off_approved_by_name?: string | null;
  first_off_approved_at?: string | null;
  first_off_notes?: string | null;
  active_machine_issue?: import("./machinist.types").MachineIssueReport | null;
  active_machine_issues?: import("./machinist.types").MachineIssueReport[];
  earliest_start_date?: string | null;
  latest_completion_date?: string | null;
  scheduled_start_time?: string | null;
  scheduled_end_time?: string | null;
  actual_start_time?: string | null;
  actual_end_time?: string | null;
  can_split?: boolean;
  original_status_label?: string | null;
  active_operator_name?: string | null;
  active_operator_avatar_url?: string | null;
  active_operator_avatar_preset_id?: string | null;
  latest_comment?: string | null;
  job_number?: string | null;
  linked_po?: {
    id: number;
    po_number: string;
    status: string;
    receiving_status?: string | null;
    created_at?: string | null;
    received_dates?: string[];
  } | null;
  needs_subcontract_po?: boolean;
  active_tool_breakage_block?: any;
  active_tool_breakage_alert?: any;
}

export interface JobCadModel {
  id: number;
  itemId?: number;
  fileName?: string;
  stepPath?: string;
  fileSize?: number;
  uploadedAt?: string;
  thumbnailUrl?: string | null;
  rawUrl?: string;
}

export interface JobCadItemGroup {
  itemId: number;
  itemName: string;
  itemCode: string;
  quantity?: number | null;
  isFinishedGood?: boolean;
  cadModels: JobCadModel[];
}

export interface JobDetail extends JobListItem {
  priority?: string | null;
  on_hand?: number;
  qty_reserved?: number;
  qty_available?: number;
  required_to_produce?: number;
  total_order?: number;
  is_fully_subcontracted?: boolean;
  units_completed_full_routing_sequence?: number;
  subcontract_eligible_qty?: number;
  subcontract_toggle_available?: boolean;
  routing_all_operations_complete?: boolean;
  vendor_id?: number | null;
  vendor_name?: string | null;
  linked_vendor_name?: string | null;
  quotation_vendor_id?: number | null;
  quotation_vendor_name?: string | null;
  source_vendor_id?: number | null;
  source_vendor_name?: string | null;
  sourceType?: JobSourceType;
  subcontractMaterialProvided?: boolean | null;
  freeIssueExpectedDate?: string | null;
  freeIssueReceivedDate?: string | null;
  reservedQtyForJob?: number;
  produceQty?: number;
  needsSubcontractPo?: boolean;
  item_linked_to_catalog?: boolean;
  catalog_item_id?: number | null;
  all_components_in_stock?: boolean;
  component_breakdown?: JobComponentBreakdown[];
  allocations?: JobMaterialAllocation[];
  estimated_setup_time_minutes?: number | null;
  estimated_runtime_minutes?: number | null;
  total_setup_time_minutes?: number;
  total_runtime_minutes?: number;
  actual_setup_seconds?: number;
  actual_runtime_seconds?: number;
  actual_setup_minutes?: number;
  actual_runtime_minutes?: number;
  coded_hourly_rate?: number | null;
  actual_hourly_rate?: number | null;
  earliest_start_date?: string | null;
  latest_completion_date?: string | null;
  inventory_posted_at?: string | null;
  allocation_date?: string | null;
  allocationDate?: string | null;
  can_split?: boolean;
  has_routing?: boolean;
  routing_operations?: JobRoutingOperation[];
  operation_jobs?: JobOperationJob[];
  materialCostActual?: string;
  laborCostActual?: string;
  totalCost?: string;
  margin?: string;
  revenue?: string;
  materialCostEstimated?: string;
  laborCostEstimated?: string;
  totalCostEstimated?: string;
  marginEstimated?: string;
  ordered_date?: string | null;
  production_due_date?: string | null;
  ship_by_date?: string | null;
  delivery_due_date?: string | null;
  sales_order_id?: number | null;
  sales_order_item_id?: number | null;
  item_id?: number | null;
  job_linked_purchase_orders?: Array<{
    id: number;
    po_number: string;
    status: string;
    receiving_status?: string | null;
    items_total?: number;
    total_cost?: number;
    item_label?: string | null;
    item_quantity?: number | null;
    po_type?: string | null;
    is_subcontract_po?: boolean;
    grns?: Array<{
      id: number;
      grn_number: string;
      received_date?: string | null;
      item_label?: string | null;
      quantity?: number | null;
    }>;
  }>;
  linked_purchase_orders?: Array<{
    id: number;
    po_number: string;
    status: string;
    receiving_status?: string | null;
    items_total?: number;
    total_cost?: number;
    item_label?: string | null;
    item_quantity?: number | null;
    po_type?: string | null;
    is_subcontract_po?: boolean;
    grns?: Array<{
      id: number;
      grn_number: string;
      received_date?: string | null;
      item_label?: string | null;
      quantity?: number | null;
    }>;
  }>;
  job_linked_grns?: Array<{
    id: number;
    grn_number: string;
    received_date?: string | null;
    po_id?: number;
    po_number?: string;
    item_label?: string | null;
    quantity?: number | null;
  }>;
  component_condition_history?: JobComponentConditionHistoryEntry[];
  component_condition_summary?: JobComponentConditionSummary[];
  free_issue_allocation_tracker?: FreeIssueAllocationTracker | null;
  item?: {
    id: number;
    free_issue: boolean;
    free_issue_eta?: string | null;
    received_qty: number;
    quantity: number;
    price?: number;
    itemId?: string | null;
    vendor_id?: number | null;
    vendor_name?: string | null;
    is_subcontracted?: boolean;
    grn_number?: string | null;
    reserve_qty: number;
    fulfillment_mode: string | null;
    free_issue_components?: string | null;
  } | null;
}

export interface JobStats {
  all: number;
  allValue: number;
  pending: number;
  pendingValue: number;
  inProgress: number;
  inProgressValue: number;
  completed: number;
  completedValue: number;
  cancelled: number;
  cancelledValue: number;
}
