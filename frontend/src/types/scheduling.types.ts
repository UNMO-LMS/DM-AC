export type SchedulingCategory = "machine" | "process" | "subcontractor";

export type SchedulingStatus =
  | "pending"
  | "scheduled"
  | "setup_pending"
  | "setup_ready"
  | "running"
  | "paused"
  | "completed"
  | "cancelled";

export interface MachineActiveBreakdown {
  id: string;
  title: string;
  severity: "warning" | "critical" | "quality";
  description: string;
  reportedByUserId: number | null;
  reportedByName: string | null;
  reportedAt: string;
  sourceAssignmentId: number;
  sourceJobId: number | null;
  /** True only for Machine Down + Halt — blocks all ops. */
  operationHalted?: boolean;
  status: "open";
}

export interface ScheduleMachine {
  id: number;
  name: string;
  code?: string | null;
  machineType?: string | null;
  category?: string;
  status?: string;
  isActive?: boolean;
  availabilityStatus?: string;
  availabilityText?: string;
  workingHours?: string;
  hourlyCost?: number;
  setupTimeMinutes?: number;
  /** Optional photo from machine settings; falls back to colored initials. */
  imageUrl?: string | null;
  /** Machinists assigned directly to this resource. */
  assignedOperators?: Array<{ id: number; fullName: string }>;
  /** Shop-floor Machine Down (halt) — blocks all ops on this machine. */
  activeBreakdown?: MachineActiveBreakdown | null;
}

export interface ScheduleAssignmentJob {
  id: number;
  job_number?: string | null;
  job_notes?: string | null;
  status?: string;
  ordered_qty?: number;
  produced_qty?: number;
  earliest_start_date?: string | null;
  latest_completion_date?: string | null;
  is_fully_subcontracted?: boolean;
  schedule_color_index?: number | null;
  sourceType?: string | null;
  item?: ScheduleAssignmentItem | null;
}

export interface ScheduleAssignmentItem {
  id: number;
  item_title?: string | null;
  item_subtitle?: string | null;
  item_quantity?: number;
  free_issue?: boolean;
}

export interface ScheduleAssignment {
  id: number;
  job_id: number;
  machine_id: number;
  machine_name: string;
  machine_code?: string | null;
  scheduling_status: SchedulingStatus | string;
  display_status?: string;
  scheduled_start_time?: string | null;
  setup_time_minutes?: number;
  estimated_runtime_minutes?: number;
  actual_runtime_minutes?: number | null;
  actual_setup_minutes?: number | null;
  setup_elapsed_seconds?: number;
  runtime_elapsed_seconds?: number;
  timer_phase?: "setup" | "runtime" | null;
  actual_setup_start_time?: string | null;
  actual_operation_start_time?: string | null;
  assigned_quantity?: number;
  queue_position?: number | null;
  sequence_order?: number | null;
  operation_name?: string | null;
  operation_sequence?: number | null;
  parent_job_id?: number | null;
  production_part_id?: number | null;
  switched_part_label?: string | null;
  switched_part_tag?: string | null;
  is_switched_part?: boolean;
  schedule_color_index?: number | null;
  setup_progress?: number;
  operation_progress?: number;
  is_setup_broken?: boolean;
  ordered_qty?: number;
  is_overdue?: boolean;
  due_date_urgent?: boolean;
  production_due_date?: string | null;
  routing_image_url?: string | null;
  estimated_produced?: number | null;
  estimated_completion_time?: string | null;
  latest_comment?: string | null;
  /** Assignment notes JSON (timers, tool blocks, actual seconds, etc.). */
  notes?: string | null;
  previous_machine_name?: string | null;
  transfer_to_machine_name?: string | null;
  transfer_message?: string | null;
  handoff_from_name?: string | null;
  handoff_to_name?: string | null;
  handoff_message?: string | null;
  responsible_user_id?: number | null;
  responsible_user_name?: string | null;
  setup_responsible_avatar_url?: string | null;
  setup_responsible_avatar_preset_id?: string | null;
  active_operator_id?: number | null;
  active_operator_name?: string | null;
  active_operator_avatar_url?: string | null;
  active_operator_avatar_preset_id?: string | null;
  base_scheduling_status?: string | null;
  original_status_label?: string | null;
  /** True when setup finished (awaiting labor) or labor already started. */
  setup_completed?: boolean;
  is_fully_subcontracted?: boolean;
  is_routing_locked?: boolean;
  routing_locked_reason?: string | null;
  first_off_required?: boolean;
  first_off_duration_minutes?: number;
  first_off_cost?: number;
  first_off_status?: string;
  fo_run_piece_rule_enabled?: boolean;
  fo_plan_assumes_approved?: boolean;
  setup_attempt_count?: number;
  fo_attempt_count?: number;
  active_machine_issue?: import("./machinist.types").MachineIssueReport | null;
  active_machine_issues?: import("./machinist.types").MachineIssueReport[];
  /** Machine-level break — when set, all ops on this machine are blocked. */
  machine_active_breakdown?: MachineActiveBreakdown | null;
  active_tool_breakage_block?: import("./machinist.types").ToolBreakageReport | null;
  active_tool_breakage_alert?: import("./machinist.types").ToolBreakageReport | null;
  job?: ScheduleAssignmentJob | null;
  item?: ScheduleAssignmentItem | null;
  sales_order?: {
    id: number;
    sales_order_number?: string;
    customer_name?: string;
    customer_id?: number | null;
  } | null;
  customer_name?: string | null;
}

export interface UnassignedJob {
  id: number;
  job_number?: string | null;
  item_title?: string | null;
  customer_name?: string | null;
  operation_name?: string;
  operation_sequence?: number;
  parent_job_id?: number | null;
  required_machine_type?: string | null;
  machine_work_category_id?: number | null;
  machine_work_category_name?: string | null;
  unassigned_reason?: string | null;
  estimated_setup_time_minutes?: number | null;
  estimated_runtime_minutes?: number | null;
  ordered_qty?: number;
}

export interface SchedulingStats {
  machines: number;
  assignments: number;
  running: number;
  unassigned: number;
  overdue: number;
}
