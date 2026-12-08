import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Unique,
  CreateDateColumn,
} from "typeorm";
import { WorkflowTag } from "./WorkflowTag";
import { User } from "./User";

@Entity("workflow_tag_memberships")
@Unique(["tag", "employee"])
export class WorkflowTagMembership {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "tag_id", type: "int" })
  tagId!: number;

  @ManyToOne(() => WorkflowTag, (t) => t.memberships, { onDelete: "CASCADE" })
  @JoinColumn({ name: "tag_id" })
  tag!: WorkflowTag;

  @Column({ name: "employee_id", type: "int" })
  employeeId!: number;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "employee_id" })
  employee!: User;

  /** 1 = highest priority / first responsible */
  @Column({ name: "priority_order", type: "int", default: 1 })
  priorityOrder!: number;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;
}
