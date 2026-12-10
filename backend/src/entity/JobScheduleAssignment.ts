import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
  RelationId,
} from "typeorm";
import { SalesOrderItemJob } from "./SalesOrderItemJob";
import { Machine } from "./Machine";

@Entity("job_schedule_assignments")
@Index(["job"])
@Index(["machine"])
@Index(["scheduledStartTime"])
@Index(["machine", "scheduledStartTime"])
@Index("idx_jsa_machine_scheduling_status", ["machine", "schedulingStatus"])
export class JobScheduleAssignment {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => SalesOrderItemJob, { onDelete: "CASCADE" })
  @JoinColumn({ name: "job_id" })
  job!: SalesOrderItemJob;

  @RelationId((assignment: JobScheduleAssignment) => assignment.job)
  jobId!: number;

  @ManyToOne(() => Machine, (machine) => machine.jobAssignments)
  @JoinColumn({ name: "machine_id" })
  machine!: Machine;

  @Column({ name: "scheduled_start_time", type: "datetime", nullable: true })
  scheduledStartTime!: Date | null;

  @Column({ name: "scheduled_end_time", type: "datetime", nullable: true })
  scheduledEndTime!: Date | null;

  @Column({ name: "actual_start_time", type: "datetime", nullable: true })
  actualStartTime!: Date | null;

  @Column({ name: "actual_end_time", type: "datetime", nullable: true })
  actualEndTime!: Date | null;

  @Column({ name: "actual_setup_start_time", type: "datetime", nullable: true })
  actualSetupStartTime!: Date | null;

  @Column({ name: "actual_operation_start_time", type: "datetime", nullable: true })
  actualOperationStartTime!: Date | null;

  @Column({ name: "machine_type_validated", type: "boolean", default: false })
  machineTypeValidated!: boolean;

  @Column({ name: "setup_time_minutes", type: "int", nullable: true })
  setupTimeMinutes!: number | null;

  @Column({ name: "estimated_runtime_minutes", type: "int", nullable: true })
  estimatedRuntimeMinutes!: number | null;

  /**
   * True when estimated_runtime_minutes was written under FO_RUN_PIECE_RULE (qty-1).
   * Null/false = legacy full-qty total — never invert with (qty-1).
   */
  @Column({ name: "run_rule_planned", type: "boolean", nullable: true, default: null })
  runRulePlanned!: boolean | null;

  /** Setup attempts including the first (increments on FO-reject rework). */
  @Column({ name: "setup_attempt_count", type: "int", default: 1 })
  setupAttemptCount!: number;

  /** Audit-only count of FO rejection attempts. */
  @Column({ name: "fo_attempt_count", type: "int", default: 0 })
  foAttemptCount!: number;

  @Column({ name: "actual_runtime_minutes", type: "int", nullable: true })
  actualRuntimeMinutes!: number | null;

  @Column({ name: "first_off_required", type: "boolean", default: false })
  firstOffRequired!: boolean;

  @Column({ name: "first_off_duration_minutes", type: "decimal", precision: 10, scale: 2, default: 0 })
  firstOffDurationMinutes!: number;

  @Column({ name: "first_off_cost", type: "decimal", precision: 12, scale: 2, default: 0 })
  firstOffCost!: number;

  @Column({
    name: "first_off_status",
    type: "varchar",
    length: 32,
    default: "not_required",
  })
  firstOffStatus!: "not_required" | "pending" | "approved" | "rejected";

  @Column({ name: "first_off_approved_by_user_id", type: "int", nullable: true })
  firstOffApprovedByUserId!: number | null;

  @Column({ name: "first_off_approved_by_name", type: "varchar", length: 255, nullable: true })
  firstOffApprovedByName!: string | null;

  @Column({ name: "first_off_approved_at", type: "datetime", nullable: true })
  firstOffApprovedAt!: Date | null;

  @Column({ name: "first_off_rejected_by_user_id", type: "int", nullable: true })
  firstOffRejectedByUserId!: number | null;

  @Column({ name: "first_off_rejected_by_name", type: "varchar", length: 255, nullable: true })
  firstOffRejectedByName!: string | null;

  @Column({ name: "first_off_rejected_at", type: "datetime", nullable: true })
  firstOffRejectedAt!: Date | null;

  @Column({ name: "first_off_notes", type: "text", nullable: true })
  firstOffNotes!: string | null;

  @Column({ name: "assigned_quantity", type: "int", nullable: true })
  assignedQuantity!: number | null;

  @Column({
    name: "scheduling_status",
    type: "enum",
    enum: ["pending", "scheduled", "setup_pending", "setup_ready", "running", "paused", "completed", "cancelled"],
    default: "pending",
  })
  schedulingStatus!: string;

  @Column({ name: "sequence_order", type: "int", nullable: true })
  sequenceOrder!: number | null;

  @Column({ name: "assigned_by", type: "int", nullable: true })
  assignedBy!: number | null;

  /**
   * Current shop-floor owner for tag-based Machine|Process workflow.
   * Priority #1 (first available) until they hand off to the next tag member.
   */
  @Column({ name: "responsible_user_id", type: "int", nullable: true })
  responsibleUserId!: number | null;

  @Column({ name: "notes", type: "text", nullable: true })
  notes!: string | null;

  @Column({ name: "coded_hourly_rate", type: "decimal", precision: 12, scale: 2, nullable: true })
  codedHourlyRate!: number | null;

  @Column({ name: "coded_setup_minutes", type: "int", nullable: true })
  codedSetupMinutes!: number | null;

  @Column({ name: "coded_runtime_minutes", type: "int", nullable: true })
  codedRuntimeMinutes!: number | null;

  @Column({ name: "coded_machine_cost", type: "decimal", precision: 12, scale: 2, nullable: true })
  codedMachineCost!: number | null;

  @Column({ name: "actual_hourly_rate", type: "decimal", precision: 12, scale: 2, nullable: true })
  actualHourlyRate!: number | null;

  @Column({ name: "actual_machine_cost", type: "decimal", precision: 12, scale: 2, nullable: true })
  actualMachineCost!: number | null;

  // ===============================
  // Queue and timer fields
  // ===============================

  @Column({ name: "queue_position", type: "int", nullable: true })
  queuePosition!: number | null;

  @Column({ name: "started_at", type: "datetime", nullable: true })
  startedAt!: Date | null;

  @Column({ name: "completed_at", type: "datetime", nullable: true })
  completedAt!: Date | null;

  @Column({ name: "estimated_completion_time", type: "datetime", nullable: true })
  estimatedCompletionTime!: Date | null;

  @Column({ name: "next_task_ready_notification_sent", type: "boolean", default: false })
  nextTaskReadyNotificationSent!: boolean;

  @Column({ name: "is_setup_broken", type: "boolean", default: false })
  isSetupBroken!: boolean;

  /** When set, this schedule row is a switched production part/batch (same parent job). */
  @Column({ name: "production_part_id", type: "int", nullable: true })
  productionPartId!: number | null;

  @Column({ name: "pause_count", type: "int", nullable: true, default: 0 })
  pauseCount!: number | null;

  @Column({ name: "total_pause_duration_minutes", type: "int", nullable: true, default: 0 })
  totalPauseDurationMinutes!: number | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}

