import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from "typeorm";
import { User } from "./User";

export type MachineAssignmentApprovalStatus = "pending" | "approved" | "rejected";

@Entity({ name: "machine_assignment_requests" })
@Index("IDX_machine_assignment_req_status", ["approvalStatus"])
@Index("IDX_machine_assignment_req_user", ["userId"])
export class MachineAssignmentRequest {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "user_id", type: "int" })
  userId!: number;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "user_id" })
  user!: User;

  @Column({ name: "employee_name", type: "varchar", length: 255 })
  employeeName!: string;

  /** Machine / process IDs requested in this batch */
  @Column({ name: "machine_ids", type: "json" })
  machineIds!: number[];

  /** Snapshot of names for manager inbox display */
  @Column({ name: "machine_names", type: "json" })
  machineNames!: string[];

  @Column({
    name: "approval_status",
    type: "varchar",
    length: 20,
    default: "pending",
  })
  approvalStatus!: MachineAssignmentApprovalStatus;

  @Column({ name: "reviewed_by", type: "int", nullable: true })
  reviewedBy!: number | null;

  @Column({ name: "reviewed_at", type: "datetime", nullable: true })
  reviewedAt!: Date | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;
}
