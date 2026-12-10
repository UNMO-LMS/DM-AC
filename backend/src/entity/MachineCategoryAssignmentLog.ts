import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { SalesOrderItemJob } from "./SalesOrderItemJob";
import { MachineWorkCategory } from "./MachineWorkCategory";
import { Machine } from "./Machine";

@Entity("machine_category_assignment_log")
export class MachineCategoryAssignmentLog {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "job_id", type: "int" })
  jobId!: number;

  @ManyToOne(() => SalesOrderItemJob, { onDelete: "CASCADE" })
  @JoinColumn({ name: "job_id" })
  job!: SalesOrderItemJob;

  @Column({ name: "operation_name", type: "varchar", length: 255, nullable: true })
  operationName!: string | null;

  @Column({ name: "operation_sequence", type: "int", nullable: true })
  operationSequence!: number | null;

  @Column({ name: "category_id", type: "int" })
  categoryId!: number;

  @ManyToOne(() => MachineWorkCategory, { onDelete: "CASCADE" })
  @JoinColumn({ name: "category_id" })
  category!: MachineWorkCategory;

  @Column({ name: "chosen_machine_id", type: "int" })
  chosenMachineId!: number;

  @ManyToOne(() => Machine, { onDelete: "CASCADE" })
  @JoinColumn({ name: "chosen_machine_id" })
  chosenMachine!: Machine;

  @Column({ name: "reason", type: "varchar", length: 32 })
  reason!: "free" | "min_pending";

  @Column({ name: "pending_counts_json", type: "json", nullable: true })
  pendingCountsJson!: Record<string, number> | null;

  @Column({ name: "assigned_by_user_id", type: "int", nullable: true })
  assignedByUserId!: number | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;
}
