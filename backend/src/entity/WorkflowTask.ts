import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";
import { User } from "./User";
import { WorkflowTag } from "./WorkflowTag";

export type WorkflowTaskStatus = "pending" | "processing" | "completed" | "cancelled";

/** One unit of tagged work: a page, section or field of a single record. */
@Entity("workflow_tasks")
@Index("UQ_workflow_tasks_target", ["entityType", "entityId", "sectionKey", "fieldKey"], { unique: true })
@Index("IDX_workflow_tasks_assignee", ["assigneeId", "status"])
@Index("IDX_workflow_tasks_tag", ["tagId", "status"])
export class WorkflowTask {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "entity_type", type: "varchar", length: 50 })
  entityType!: string;

  @Column({ name: "entity_id", type: "int" })
  entityId!: number;

  @Column({ name: "section_key", type: "varchar", length: 100 })
  sectionKey!: string;

  /** Empty string = the whole section. */
  @Column({ name: "field_key", type: "varchar", length: 100, default: "" })
  fieldKey!: string;

  @Column({ name: "tag_id", type: "int" })
  tagId!: number;

  @ManyToOne(() => WorkflowTag, { onDelete: "CASCADE" })
  @JoinColumn({ name: "tag_id" })
  tag!: WorkflowTag;

  /** Null when nobody in the tag is available. */
  @Column({ name: "assignee_id", type: "int", nullable: true })
  assigneeId!: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "assignee_id" })
  assignee!: User | null;

  @Column({ type: "varchar", length: 20, default: "pending" })
  status!: WorkflowTaskStatus;

  @Column({ name: "entity_label", type: "varchar", length: 255, nullable: true })
  entityLabel!: string | null;

  @Column({ name: "entity_subtitle", type: "varchar", length: 255, nullable: true })
  entitySubtitle!: string | null;

  /** Labels of what is still empty, for the queue. */
  @Column({ name: "missing_fields", type: "json", nullable: true })
  missingFields!: string[] | null;

  /** Fields filled from the customer by someone outside the tag. The tag confirms them. */
  @Column({ name: "review_fields", type: "json", nullable: true })
  reviewFields!: string[] | null;

  /** Someone chose "Mark done": do not reopen when data is still empty. */
  @Column({ name: "completed_manually", type: "boolean", default: false })
  completedManually!: boolean;

  @Column({ name: "created_by", type: "int", nullable: true })
  createdBy!: number | null;

  @Column({ name: "passed_by", type: "int", nullable: true })
  passedBy!: number | null;

  @Column({ name: "pass_note", type: "varchar", length: 500, nullable: true })
  passNote!: string | null;

  @Column({ name: "assigned_at", type: "datetime" })
  assignedAt!: Date;

  /** Null until the assignee has been told about the task. */
  @Column({ name: "notified_at", type: "datetime", nullable: true })
  notifiedAt!: Date | null;

  @Column({ name: "completed_at", type: "datetime", nullable: true })
  completedAt!: Date | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;
}
