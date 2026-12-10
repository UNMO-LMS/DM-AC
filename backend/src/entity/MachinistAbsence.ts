import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { User } from "./User";

export type AbsenceType = "sick" | "holiday" | "personal" | "other";
export type AbsenceApprovalStatus = "pending" | "approved" | "rejected";

@Entity({ name: "machinist_absences" })
export class MachinistAbsence {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "machinist_id", type: "int" })
  machinistId!: number;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "machinist_id" })
  machinist!: User;

  @Column({ name: "machinist_name", type: "varchar", length: 255 })
  machinistName!: string;

  @Column({ name: "start_date", type: "date" })
  startDate!: string;

  @Column({ name: "end_date", type: "date" })
  endDate!: string;

  @Column({
    name: "absence_type",
    type: "enum",
    enum: ["sick", "holiday", "personal", "other"],
    default: "other",
  })
  absenceType!: AbsenceType;

  /** Machinist self-requests start as pending; admin/calendar leave is approved. */
  @Column({
    name: "approval_status",
    type: "varchar",
    length: 20,
    default: "pending",
  })
  approvalStatus!: AbsenceApprovalStatus;

  @Column({ name: "reviewed_by", type: "int", nullable: true })
  reviewedBy!: number | null;

  @Column({ name: "reviewed_at", type: "datetime", nullable: true })
  reviewedAt!: Date | null;

  @Column({ type: "text", nullable: true })
  notes!: string | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;
}
