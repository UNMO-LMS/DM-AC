import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from "typeorm";
import { JobDimensionalPlanVersion } from "./JobDimensionalPlanVersion";
import { JobDimensionalPlanRow } from "./JobDimensionalPlanRow";

export type DimensionalLinkMethod = "text_layer" | "ocr" | "manual";

/** Audit trail for Apply on link / re-run measurement changes. */
@Entity("job_dimensional_row_change_history")
@Index("IDX_DIM_ROW_HIST_VERSION", ["planVersionId"])
@Index("IDX_DIM_ROW_HIST_ROW", ["planRowId"])
export class JobDimensionalRowChangeHistory {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "plan_version_id", type: "int" })
  planVersionId!: number;

  @ManyToOne(() => JobDimensionalPlanVersion, { onDelete: "CASCADE" })
  @JoinColumn({ name: "plan_version_id" })
  planVersion!: JobDimensionalPlanVersion;

  @Column({ name: "plan_row_id", type: "int" })
  planRowId!: number;

  @ManyToOne(() => JobDimensionalPlanRow, { onDelete: "CASCADE" })
  @JoinColumn({ name: "plan_row_id" })
  planRow!: JobDimensionalPlanRow;

  @Column({ name: "balloon_ref", type: "int" })
  balloonRef!: number;

  @Column({ name: "old_dimension_text", type: "varchar", length: 500, nullable: true })
  oldDimensionText!: string | null;

  @Column({ name: "new_dimension_text", type: "varchar", length: 500, nullable: true })
  newDimensionText!: string | null;

  @Column({ name: "old_min_value", type: "decimal", precision: 18, scale: 6, nullable: true })
  oldMinValue!: string | null;

  @Column({ name: "old_max_value", type: "decimal", precision: 18, scale: 6, nullable: true })
  oldMaxValue!: string | null;

  @Column({ name: "new_min_value", type: "decimal", precision: 18, scale: 6, nullable: true })
  newMinValue!: string | null;

  @Column({ name: "new_max_value", type: "decimal", precision: 18, scale: 6, nullable: true })
  newMaxValue!: string | null;

  @Column({
    type: "enum",
    enum: ["text_layer", "ocr", "manual"],
  })
  method!: DimensionalLinkMethod;

  @Column({ name: "user_id", type: "int", nullable: true })
  userId!: number | null;

  @Column({ type: "varchar", length: 500, nullable: true })
  note!: string | null;

  @CreateDateColumn({ name: "created_at", type: "datetime", precision: 6 })
  createdAt!: Date;
}
