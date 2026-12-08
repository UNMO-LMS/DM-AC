import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { MachineShift } from "./MachineShift";
import { JobScheduleAssignment } from "./JobScheduleAssignment";
import { MachineMaintenance } from "./MachineMaintenance";
import { MachineWorkCategory } from "./MachineWorkCategory";

@Entity("machines")
export class Machine {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  name!: string;

  @Column({ unique: true })
  code!: string;

  @Column({ name: "machine_type", nullable: true })
  machineType!: string | null;

  @Column({ name: "image_url", type: "text", nullable: true })
  imageUrl!: string | null;

  @Column({ name: "gallery_images", type: "simple-json", nullable: true })
  galleryImages!: string[] | null;

  @Column({ name: "specifications", type: "simple-json", nullable: true })
  specifications!: Array<{ label: string; value: string }> | Array<{ title?: string; items?: { label: string; value: string }[]; blocks?: Array<{ type: string; text?: string; url?: string; caption?: string; rows?: { label: string; value: string }[] }> }> | null;

  @Column({ name: "characteristics", type: "simple-json", nullable: true })
  characteristics!: Array<{ label: string; value: string }> | Array<{ title?: string; items?: { label: string; value: string }[]; blocks?: Array<{ type: string; text?: string; url?: string; caption?: string; rows?: { label: string; value: string }[] }> }> | null;

  @Column({ name: "characteristic_images", type: "simple-json", nullable: true })
  characteristicImages!: string[] | null;

  @Column({
    type: "enum",
    enum: ["active", "inactive", "maintenance", "retired"],
    default: "active",
  })
  status!: string;

  @Column({
    type: "enum",
    enum: ["machine", "process", "subcontractor"],
    default: "machine",
  })
  category!: string;

  /** Optional work category for automatic assignment (Sliding Head, etc.). */
  @Column({ name: "work_category_id", type: "int", nullable: true })
  workCategoryId!: number | null;

  @ManyToOne(() => MachineWorkCategory, (cat) => cat.machines, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "work_category_id" })
  workCategory!: MachineWorkCategory | null;

  @Column({ name: "capacity_per_hour", type: "decimal", precision: 10, scale: 2, nullable: true })
  capacityPerHour!: number | null;

  @Column({ name: "setup_time_minutes", type: "int", default: 0 })
  setupTimeMinutes!: number;

  @Column({ type: "text", nullable: true })
  description!: string | null;

  @Column({ nullable: true })
  location!: string | null;

  @Column({ name: "is_active", type: "boolean", default: true })
  isActive!: boolean;

  /**
   * Open shop-floor machine issue (Warning / Machine Down / Quality Alert).
   * When operationHalted is true (Machine Down + Halt), all ops on this machine are blocked.
   */
  @Column({ name: "active_breakdown", type: "simple-json", nullable: true })
  activeBreakdown!: {
    id: string;
    title: string;
    severity: "warning" | "critical" | "quality";
    description: string;
    reportedByUserId: number | null;
    reportedByName: string | null;
    reportedAt: string;
    sourceAssignmentId: number;
    sourceJobId: number | null;
    operationHalted?: boolean;
    status: "open";
  } | null;

  @OneToMany(() => MachineShift, (shift) => shift.machine)
  shifts!: MachineShift[];

  @OneToMany(() => JobScheduleAssignment, (assignment) => assignment.machine)
  jobAssignments!: JobScheduleAssignment[];

  @OneToMany(() => MachineMaintenance, (maintenance) => maintenance.machine)
  maintenanceRecords!: MachineMaintenance[];

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}

