import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  OneToMany,
  UpdateDateColumn
} from "typeorm";

import { SalesOrderItem } from "./SalesOrderItem";
import { Vendor } from "./Vendor";

@Entity("sales_order_item_jobs")
@Index("idx_jobs_sales_order_item_id", ["item"])
@Index("idx_jobs_type_status", ["job_type", "status"])
export class SalesOrderItemJob {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => SalesOrderItem, { onDelete: "CASCADE", nullable: true })
  @JoinColumn({ name: "sales_order_item_id" })
  item!: SalesOrderItem | null;

  /** Catalog item for stock jobs (no sales order line). */
  @Column({ name: "catalog_item_id", type: "int", nullable: true })
  catalogItemId!: number | null;

  @Column({ name: "job_origin", type: "varchar", length: 20, default: "sales_order" })
  jobOrigin!: "sales_order" | "stock";

  @Column({ name: "job_number", length: 100, nullable: true })
  job_number!: string | null;

  @Column({ default: "Active" })
  status!: string;

  @Column({ nullable: true })
  priority!: string;

  @Column({ type: "date", nullable: true })
  due_date!: string | null;

  @Column({ type: "int", default: 0 })
  ordered_qty!: number;

  @Column({ type: "int", default: 0 })
  produced_qty!: number;

  @Column({ type: "int", default: 0 })
  shipped_qty!: number;

  @Column({ type: "mediumtext", nullable: true })
  job_notes!: string | null;

  // ===============================
  // Job Type: Production vs Scheduling
  // ===============================

  @Column({ name: "job_type", type: "enum", enum: ["Production", "Scheduling"], default: "Scheduling" })
  job_type!: "Production" | "Scheduling";

  @Column({ type: "decimal", precision: 10, scale: 2, default: 0, nullable: true })
  material_cost_actual!: number | null;

  @Column({ type: "decimal", precision: 10, scale: 2, default: 0, nullable: true })
  labor_cost_actual!: number | null;

  @Column({ type: "decimal", precision: 10, scale: 2, default: 0, nullable: true })
  total_cost_actual!: number | null;

  @Column({ type: "decimal", precision: 10, scale: 2, default: 0, nullable: true })
  margin_actual!: number | null;

  // ===============================
  // Resource allocation fields
  // ===============================

  @Column({ name: "resources_allocated", type: "boolean", default: false })
  resourcesAllocated!: boolean;

  @Column({ name: "allocation_date", type: "datetime", nullable: true })
  allocationDate!: Date | null;

  // ===============================
  // Scheduling-related fields
  // ===============================

  @Column({ name: "estimated_setup_time_minutes", type: "int", nullable: true })
  estimated_setup_time_minutes!: number | null;

  @Column({ name: "estimated_runtime_minutes", type: "int", nullable: true })
  estimated_runtime_minutes!: number | null;

  /**
   * True when estimated_runtime_minutes was written under FO_RUN_PIECE_RULE (qty-1).
   * Null/false = legacy full-qty total.
   */
  @Column({ name: "run_rule_planned", type: "boolean", nullable: true, default: null })
  runRulePlanned!: boolean | null;

  @Column({ name: "first_off_required", type: "boolean", default: false })
  first_off_required!: boolean;

  @Column({ name: "first_off_duration_minutes", type: "decimal", precision: 10, scale: 2, default: 0 })
  first_off_duration_minutes!: number;

  @Column({ name: "first_off_cost", type: "decimal", precision: 12, scale: 2, default: 0 })
  first_off_cost!: number;

  @Column({ name: "required_machine_type", nullable: true })
  required_machine_type!: string | null;

  @Column({ name: "machine_work_category_id", type: "int", nullable: true })
  machineWorkCategoryId!: number | null;

  @Column({ name: "scheduling_priority", type: "int", default: 0 })
  scheduling_priority!: number;

  @Column({ name: "can_split", type: "boolean", default: false })
  can_split!: boolean;

  @Column({ name: "earliest_start_date", type: "date", nullable: true })
  earliest_start_date!: string | null;

  @Column({ name: "latest_completion_date", type: "date", nullable: true })
  latest_completion_date!: string | null;

  @Column({ name: "inventory_posted_at", type: "datetime", nullable: true })
  inventory_posted_at!: Date | null;

  @Column({ name: "inventory_reserved_at", type: "datetime", nullable: true })
  inventory_reserved_at!: Date | null;

  @Column({ name: "inventory_shipped_at", type: "datetime", nullable: true })
  inventory_shipped_at!: Date | null;

  @Column({ name: "is_fully_subcontracted", type: "boolean", default: false })
  is_fully_subcontracted!: boolean;

  @Column({ name: "fully_subcontracted_at", type: "datetime", nullable: true })
  fully_subcontracted_at!: Date | null;

  @Column({ name: "vendor_id", type: "int", nullable: true })
  vendor_id!: number | null;

  /**
   * Material sourcing taxonomy — drives Job detail tags/UI (Plan A).
   * reserved | free_issue | reserved_partial | subcontract_full | standard_manufacture
   */
  @Column({ name: "source_type", type: "varchar", length: 40, default: "standard_manufacture" })
  sourceType!: string;

  /** When sourceType === subcontract_full: company provides material to vendor. */
  @Column({ name: "subcontract_material_provided", type: "boolean", nullable: true, default: null })
  subcontractMaterialProvided!: boolean | null;

  @Column({ name: "free_issue_expected_date", type: "date", nullable: true })
  freeIssueExpectedDate!: string | null;

  @Column({ name: "free_issue_received_date", type: "date", nullable: true })
  freeIssueReceivedDate!: string | null;

  @ManyToOne(() => Vendor, { nullable: true })
  @JoinColumn({ name: "vendor_id" })
  vendor!: Vendor | null;

  // ===============================
  // Hierarchy: Sub-Jobs / Operations
  // ===============================

  @Column({ name: "parent_job_id", type: "int", nullable: true })
  parentJobId!: number | null;

  @ManyToOne(() => SalesOrderItemJob, (job) => job.subJobs, { nullable: true, onDelete: "CASCADE" })
  @JoinColumn({ name: "parent_job_id" })
  parentJob!: SalesOrderItemJob | null;

  @OneToMany(() => SalesOrderItemJob, (job) => job.parentJob)
  subJobs!: SalesOrderItemJob[];

  @OneToMany("JobMaterialAllocation", "job")
  allocations!: any[];

  @Column({ name: "dismissed_stock_prompt", type: "boolean", default: false })
  dismissed_stock_prompt!: boolean;

  /** Historical snapshot of BOM components at the time the job was created */
  @Column({ name: "bom_snapshot", type: "json", nullable: true })
  bomSnapshot!: any[] | null;

  /** Historical snapshot of Routing operations at the time the job was created */
  @Column({ name: "routing_snapshot", type: "json", nullable: true })
  routingSnapshot!: any[] | null;

  /** Persistent schedule board card colour (0–7 palette index). */
  @Column({ name: "schedule_color_index", type: "int", nullable: true })
  scheduleColorIndex!: number | null;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
