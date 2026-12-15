export type MachinistStatusTab = "ready" | "running" | "pending" | "complete" | "all";

export interface MachinistMachine {
  id: number;
  name: string;
  code?: string | null;
  machineType?: string | null;
  category?: "machine" | "process" | "subcontractor" | string | null;
  /** available = can request; owned = already on your account; pending = awaiting manager */
  assignmentStatus?: "available" | "owned" | "pending";
  selectable?: boolean;
}

export interface MachinistAssignment {
  id: number;
  job_id?: number;
  job_number?: string | null;
  machine_id?: number;
  machine_name?: string;
  machine_type?: string;
  machine_image_url?: string | null;
  parent_job_id?: number | null;
  scheduling_status?: string;
  is_locked?: boolean;
  locked_reason?: string | null;
  is_routing_locked?: boolean;
  is_setup_broken?: boolean;
  ordered_qty?: number;
  is_queue_locked?: boolean;
  queue_locked_reason?: string | null;
  can_start?: boolean;
  awaiting_labor_start?: boolean;
  is_head_of_queue?: boolean;
  is_setup_locked_to_other?: boolean;
  setup_responsible_user_id?: number | null;
  setup_responsible_user_name?: string | null;
  setup_responsible_avatar_url?: string | null;
  setup_responsible_avatar_preset_id?: string | null;
  responsible_user_id?: number | null;
  responsible_user_name?: string | null;
  is_responsible?: boolean;
  can_handoff?: boolean;
  handoff_next_name?: string | null;
  handoff_tag_name?: string | null;
  workflow_team_name?: string | null;
  workflow_team_type?: string | null;
  previous_machine_name?: string | null;
  transfer_to_machine_name?: string | null;
  transfer_message?: string | null;
  handoff_from_name?: string | null;
  handoff_to_name?: string | null;
  handoff_message?: string | null;
  operator_name?: string | null;
  operator_avatar_url?: string | null;
  operator_avatar_preset_id?: string | null;
  active_operator_name?: string | null;
  active_operator_avatar_url?: string | null;
  active_operator_avatar_preset_id?: string | null;
  assigned_quantity?: number;
  setup_time_minutes?: number;
  estimated_runtime_minutes?: number;
  runtime_per_unit_minutes?: number | null;
  queue_position?: number | null;
  setup_progress?: number;
  operation_progress?: number;
  operation_name?: string | null;
  operation_sequence?: number | null;
  production_part_id?: number | null;
  is_switched_part?: boolean;
  switched_part_label?: string | null;
  sequenceOrder?: number | null;
  routing_image_url?: string | null;
  production_due_date?: string | null;
  earliest_start_date?: string | null;
  latest_completion_date?: string | null;
  item_title?: string | null;
  item_subtitle?: string | null;
  customer_name?: string | null;
  customer_po?: string | null;
  sales_order_number?: string | null;
  job?: {
    id: number;
    job_number?: string | null;
    ordered_qty?: number;
    produced_qty?: number;
  } | null;
  item?: {
    id: number;
    item_name?: string | null;
    item_title?: string | null;
    item_subtitle?: string | null;
    item_quantity?: number;
    item_image?: string | null;
    item_number?: string | null;
    item_code?: string | null;
    material?: string | null;
    description?: string | null;
    catalog_item_id?: number | null;
  } | null;
  sales_order?: {
    id: number;
    sales_order_number?: string;
    customer_name?: string | null;
    customer_po?: string | null;
  } | null;
  main_job_attachments?: Array<{
    id: number | string;
    key?: string;
    source?: string;
    fileName: string;
    filePath?: string;
    fileType?: string;
    rawUrl?: string;
    thumbUrl?: string | null;
    previewKind?: string;
    isPrimary?: boolean;
  }>;
  primary_attachment_key?: string | null;
  catalog_item_id?: number | null;
  item_image?: string | null;
  setup_completed?: boolean;
  actual_operation_start_time?: string | null;
  actual_setup_start_time?: string | null;
  production_job_status?: string | null;
  /** True only when production job is Completed and reusable-eligible qty remains. */
  pending_reusable?: boolean;
  component_condition_summary?: Array<{
    componentItemId: number;
    componentItemName: string;
    remainingOnJob: number;
    returnedReusable: number;
    destroyed: number;
    breakageReusableEligible?: boolean;
  }>;
  component_condition_history?: Array<{
    id: number;
    itemId: number;
    itemName: string;
    conditionType: "reusable" | "destroyed";
    quantity: number;
    notes: string | null;
    createdAt: string;
  }>;
  component_availability?: {
    allComponentsAvailable: boolean;
    components: Array<{
      componentItemId: number;
      componentItemName: string;
      requiredQuantity: number;
      availableQuantity: number;
      shortage: number;
      isAvailable: boolean;
      tags: string[];
    }>;
  } | null;
  operator_history?: Array<{
    userId?: number | null;
    name?: string | null;
    avatarUrl?: string | null;
    avatarPresetId?: string | null;
    startedAt?: string | null;
  }>;
  time_sessions_log?: Array<{
    id: string;
    phase: "setup" | "labor";
    startedAt: string;
    endedAt?: string | null;
    durationSeconds?: number | null;
    operatorName?: string | null;
    operatorId?: number | null;
    status: "active" | "paused" | "completed";
  }>;
  machine?: {
    id?: number;
    name?: string;
    code?: string;
  } | null;
  first_off_required?: boolean;
  first_off_status?: "not_required" | "pending" | "approved" | "rejected";
  first_off_duration_minutes?: number;
  first_off_cost?: number;
  first_off_approved_by_user_id?: number | null;
  first_off_approved_by_name?: string | null;
  first_off_approved_at?: string | null;
  first_off_rejected_by_user_id?: number | null;
  first_off_rejected_by_name?: string | null;
  first_off_rejected_at?: string | null;
  first_off_notes?: string | null;
  /** From API when FO_RUN_PIECE_RULE is evaluated server-side — never hardcode locally. */
  fo_run_piece_rule_enabled?: boolean;
  fo_plan_assumes_approved?: boolean;
  setup_attempt_count?: number;
  fo_attempt_count?: number;
  active_machine_issue?: MachineIssueReport | null;
  active_machine_issues?: MachineIssueReport[];
  /** Machine-level break — blocks all ops on this machine when set. */
  machine_active_breakdown?: MachineIssueReport & {
    sourceAssignmentId?: number;
    sourceJobId?: number | null;
  } | null;
  machine_issue_history?: MachineIssueReport[];
  active_tool_breakage_block?: ToolBreakageReport | null;
  active_tool_breakage_alert?: ToolBreakageReport | null;
  /** Next op on the same job (machinist complete screen). Null when this is the last op. */
  next_operation?: {
    assignment_id: number | null;
    job_id: number;
    operation_name: string | null;
    operation_sequence: number | null;
    machine_name: string | null;
    machine_id: number | null;
    is_subcontracted: boolean;
    scheduling_status: string | null;
  } | null;
}

export interface ToolBreakageReport {
  isBlocked?: boolean;
  hasAlert?: boolean;
  toolItemId?: number | null;
  toolName: string;
  brokenQuantity: number;
  shortageItems?: Array<{
    componentItemId: number;
    componentName: string;
    quantity: number;
  }>;
  reason?: string | null;
  reportedByUserId: number | null;
  reportedByName: string | null;
  reportedAt: string;
  continuedRunning?: boolean;
  isOutOfStock?: boolean;
  resolvedByUserId?: number | null;
  resolvedByName?: string | null;
  resolvedAt?: string | null;
  resolutionNotes?: string | null;
}

export interface MachineIssueReport {
  id: string;
  title: string;
  severity: "warning" | "critical" | "quality";
  description: string;
  reportedByUserId: number | null;
  reportedByName: string | null;
  reportedAt: string;
  status: "open" | "resolved";
  /** True only when Machine Down was reported with Halt Operation. */
  operationHalted?: boolean;
  resolvedByUserId?: number | null;
  resolvedByName?: string | null;
  resolvedAt?: string | null;
  resolutionNotes?: string | null;
}

export function isHaltingMachineIssue(issue: MachineIssueReport | null | undefined): boolean {
  if (!issue || issue.status !== "open") return false;
  return issue.severity === "critical" && Boolean(issue.operationHalted);
}

export function hasHaltingMachineIssue(
  issues: MachineIssueReport[] | null | undefined,
  primary?: MachineIssueReport | null
): boolean {
  if (isHaltingMachineIssue(primary)) return true;
  if (!Array.isArray(issues)) return false;
  return issues.some((i) => isHaltingMachineIssue(i));
}

export interface MachinistStatusCounts {
  ready: number;
  running: number;
  pending: number;
  complete: number;
}

export interface MachinistTimerInfo {
  scheduling_status?: string;
  phase?: "setup" | "runtime";
  is_paused?: boolean;
  setup_elapsed_seconds?: number;
  runtime_elapsed_seconds?: number;
  prior_setup_elapsed_seconds?: number;
  prior_runtime_elapsed_seconds?: number;
  setup_total_seconds?: number;
  runtime_total_seconds?: number;
  setupProgress?: number;
  operationProgress?: number;
  estimated_produced?: number;
  assigned_quantity?: number;
  produced_qty?: number;
}
