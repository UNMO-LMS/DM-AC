import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Index,
} from "typeorm";
import { User } from "./User";

@Entity("employee_break_time_audits")
@Index("IDX_break_audit_target", ["targetEmployeeId", "changedAt"])
export class EmployeeBreakTimeAudit {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "changed_by_user_id", type: "int" })
  changedByUserId!: number;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "changed_by_user_id" })
  changedBy!: User;

  @Column({ name: "target_employee_id", type: "int" })
  targetEmployeeId!: number;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "target_employee_id" })
  targetEmployee!: User;

  @Column({ name: "old_value", type: "int" })
  oldValue!: number;

  @Column({ name: "new_value", type: "int" })
  newValue!: number;

  @CreateDateColumn({ name: "changed_at", type: "datetime", precision: 6 })
  changedAt!: Date;
}
