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

export type OvertimeApprovalStatus = "pending" | "approved" | "rejected";

@Entity({ name: "weekly_overtime_approvals" })
@Index("UQ_weekly_overtime_user_week", ["userId", "weekStart"], { unique: true })
export class WeeklyOvertimeApproval {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "user_id", type: "int" })
  userId!: number;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "user_id" })
  user!: User;

  @Column({ name: "employee_name", type: "varchar", length: 255 })
  employeeName!: string;

  /** Monday of the week (YYYY-MM-DD) */
  @Column({ name: "week_start", type: "date" })
  weekStart!: string;

  /** Sunday of the week (YYYY-MM-DD) */
  @Column({ name: "week_end", type: "date" })
  weekEnd!: string;

  @Column({ name: "week_label", type: "varchar", length: 64 })
  weekLabel!: string;

  @Column({ name: "contracted_hours", type: "decimal", precision: 6, scale: 1 })
  contractedHours!: string;

  @Column({ name: "worked_hours", type: "decimal", precision: 6, scale: 1 })
  workedHours!: string;

  @Column({ name: "overtime_hours", type: "decimal", precision: 6, scale: 1 })
  overtimeHours!: string;

  @Column({
    name: "approval_status",
    type: "varchar",
    length: 20,
    default: "pending",
  })
  approvalStatus!: OvertimeApprovalStatus;

  @Column({ name: "reviewed_by", type: "int", nullable: true })
  reviewedBy!: number | null;

  @Column({ name: "reviewed_at", type: "datetime", nullable: true })
  reviewedAt!: Date | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;
}
