import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from "typeorm";
import { SalesOrderItemJob } from "./SalesOrderItemJob";
import { Item } from "./Item";

export type JobComponentConditionType = "reusable" | "destroyed";

@Entity({ name: "job_component_condition_logs" })
export class JobComponentConditionLog {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "job_id", type: "int" })
  jobId!: number;

  @ManyToOne(() => SalesOrderItemJob, { onDelete: "CASCADE" })
  @JoinColumn({ name: "job_id" })
  job!: SalesOrderItemJob;

  @Column({ name: "item_id", type: "int" })
  itemId!: number;

  @ManyToOne(() => Item, { onDelete: "CASCADE" })
  @JoinColumn({ name: "item_id" })
  item!: Item;

  @Column({ name: "condition_type", type: "varchar", length: 20 })
  conditionType!: JobComponentConditionType;

  @Column({ type: "decimal", precision: 10, scale: 2 })
  quantity!: number;

  @Column({ type: "text", nullable: true })
  notes!: string | null;

  @Column({ name: "created_by_user_id", type: "int", nullable: true })
  createdByUserId!: number | null;

  @Column({ name: "replacement_resolved", type: "boolean", default: false })
  replacementResolved!: boolean;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;
}
