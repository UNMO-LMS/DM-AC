import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";
import { Item } from "./Item";

@Entity("routing")
export class Routing {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "item_id", type: "int" })
  itemId!: number;

  @ManyToOne(() => Item, { onDelete: "CASCADE", nullable: true, eager: false })
  @JoinColumn({ name: "item_id" })
  item?: Item;

  @Column({ name: "operation_name", type: "varchar", length: 255 })
  operationName!: string;

  @Column({ name: "operation_sequence", type: "int" })
  operationSequence!: number;

  @Column({ name: "work_center_id", type: "int", nullable: true })
  workCenterId!: number | null;

  @Column({ name: "machine_work_category_id", type: "int", nullable: true })
  machineWorkCategoryId!: number | null;

  @Column({ name: "machine_type", type: "varchar", length: 100, nullable: true })
  machineType!: string | null;

  @Column({ name: "setup_time_minutes", type: "int", default: 0 })
  setupTimeMinutes!: number;

  @Column({ name: "runtime_per_unit_minutes", type: "decimal", precision: 10, scale: 2 })
  runtimePerUnitMinutes!: number;

  @Column({ name: "first_off_required", type: "boolean", default: false })
  firstOffRequired!: boolean;

  @Column({ name: "first_off_duration_minutes", type: "decimal", precision: 10, scale: 2, default: 0 })
  firstOffDurationMinutes!: number;

  @Column({ name: "first_off_cost", type: "decimal", precision: 12, scale: 2, default: 0 })
  firstOffCost!: number;

  @Column({ name: "notes", type: "text", nullable: true })
  notes!: string | null;

  @Column({ name: "image_url", type: "varchar", length: 500, nullable: true })
  imageUrl!: string | null;

  @Column({ name: "is_subcontracted", type: "boolean", default: false })
  isSubcontracted!: boolean;

  @Column({ name: "vendor_id", type: "int", nullable: true })
  vendorId!: number | null;

  @Column({ name: "expected_lead_time_days", type: "int", nullable: true })
  expectedLeadTimeDays!: number | null;

  /** Machine hourly cost at time of creation/update. Historical protection: old ops keep original cost. */
  @Column({ name: "hourly_cost_per_hour", type: "decimal", precision: 12, scale: 2, nullable: true })
  hourlyCostPerHour!: number | null;

  @Column({ name: "assigned_machinist_id", type: "int", nullable: true })
  assignedMachinistId!: number | null;

  @Column({ name: "assigned_machinist_name", type: "varchar", length: 255, nullable: true })
  assignedMachinistName!: string | null;

  @Column({ name: "color_palette_index", type: "int", nullable: true })
  colorPaletteIndex!: number | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;
}

