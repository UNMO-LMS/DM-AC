import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from "typeorm";
import { SalesOrderItemJob } from "./SalesOrderItemJob";
import { User } from "./User";
import { JobDimensionalPlanVersion } from "./JobDimensionalPlanVersion";

@Entity("job_dimensional_plans")
@Index("IDX_DIM_PLAN_JOB", ["salesOrderItemJobId"])
export class JobDimensionalPlan {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "sales_order_item_job_id", type: "int", unique: true })
  salesOrderItemJobId!: number;

  @ManyToOne(() => SalesOrderItemJob, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "sales_order_item_job_id" })
  job!: SalesOrderItemJob;

  @Column({ type: "text", nullable: true })
  notes!: string | null;

  @Column({ name: "created_by_user_id", type: "int", nullable: true })
  createdByUserId!: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "created_by_user_id" })
  createdByUser!: User | null;

  @CreateDateColumn({ name: "created_at", type: "datetime", precision: 6 })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime", precision: 6 })
  updatedAt!: Date;

  @OneToMany(() => JobDimensionalPlanVersion, (v) => v.plan)
  versions!: JobDimensionalPlanVersion[];
}
