import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { User } from "./User";

@Entity({ name: "employee_payslips" })
export class EmployeePayslip {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "user_id", type: "int" })
  userId!: number;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "user_id" })
  user!: User;

  @Column({ name: "period_label", type: "varchar", length: 120 })
  periodLabel!: string;

  @Column({ name: "period_start", type: "date", nullable: true })
  periodStart!: string | null;

  @Column({ name: "period_end", type: "date", nullable: true })
  periodEnd!: string | null;

  @Column({ type: "decimal", precision: 12, scale: 2, nullable: true })
  amount!: string | null;

  @Column({ type: "varchar", length: 8, default: "GBP" })
  currency!: string;

  @Column({ name: "file_url", type: "varchar", length: 500, nullable: true })
  fileUrl!: string | null;

  @Column({ type: "text", nullable: true })
  notes!: string | null;

  @Column({ name: "uploaded_by", type: "int" })
  uploadedBy!: number;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;
}
