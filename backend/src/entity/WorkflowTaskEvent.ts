import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

export type WorkflowTaskEventAction =
  | "assigned"
  | "passed"
  | "started"
  | "completed"
  | "reopened"
  | "cancelled";

/** Append-only history of who held a task and when it moved. */
@Entity("workflow_task_events")
@Index("IDX_workflow_task_events_task", ["taskId"])
export class WorkflowTaskEvent {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "task_id", type: "int" })
  taskId!: number;

  @Column({ type: "varchar", length: 20 })
  action!: WorkflowTaskEventAction;

  /** Null = the system. */
  @Column({ name: "actor_id", type: "int", nullable: true })
  actorId!: number | null;

  @Column({ name: "from_user_id", type: "int", nullable: true })
  fromUserId!: number | null;

  @Column({ name: "to_user_id", type: "int", nullable: true })
  toUserId!: number | null;

  @Column({ type: "varchar", length: 500, nullable: true })
  note!: string | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;
}
