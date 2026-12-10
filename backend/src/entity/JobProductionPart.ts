import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from "typeorm";
import { SalesOrderItemJob } from "./SalesOrderItemJob";
import { JobScheduleAssignment } from "./JobScheduleAssignment";

/** A quantity batch moving through operations on one production job (not a new job). */
@Entity("job_production_parts")
@Index("IDX_production_part_parent_job", ["parentJobId"])
export class JobProductionPart {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "parent_job_id", type: "int" })
  parentJobId!: number;

  @ManyToOne(() => SalesOrderItemJob, { onDelete: "CASCADE" })
  @JoinColumn({ name: "parent_job_id" })
  parentJob!: SalesOrderItemJob;

  @Column({ name: "part_label", type: "varchar", length: 32 })
  partLabel!: string;

  @Column({ type: "int" })
  quantity!: number;

  @Column({ name: "from_operation_job_id", type: "int", nullable: true })
  fromOperationJobId!: number | null;

  @Column({ name: "current_operation_job_id", type: "int" })
  currentOperationJobId!: number;

  @Column({
    name: "status",
    type: "varchar",
    length: 32,
    default: "waiting",
  })
  status!: "waiting" | "active" | "completed";

  @Column({ name: "current_assignment_id", type: "int", nullable: true })
  currentAssignmentId!: number | null;

  @ManyToOne(() => JobScheduleAssignment, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "current_assignment_id" })
  currentAssignment!: JobScheduleAssignment | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
