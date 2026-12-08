import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from "typeorm";
import { JobDimensionalPlanVersion } from "./JobDimensionalPlanVersion";
import type { DimensionalRowConfidence, DimensionalRowSource } from "./dimensionalInspection.types";

@Entity("job_dimensional_plan_rows")
@Unique("UQ_DIM_ROW_REF", ["planVersionId", "ref"])
@Index("IDX_DIM_ROW_VERSION", ["planVersionId"])
@Index("IDX_DIM_ROW_VERSION_SORT", ["planVersionId", "sortIndex"])
export class JobDimensionalPlanRow {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "plan_version_id", type: "int" })
  planVersionId!: number;

  @ManyToOne(() => JobDimensionalPlanVersion, (v) => v.rows, { onDelete: "CASCADE" })
  @JoinColumn({ name: "plan_version_id" })
  planVersion!: JobDimensionalPlanVersion;

  @Column({ name: "sort_index", type: "int", default: 0 })
  sortIndex!: number;

  /** Balloon / table ref — integers only, renumbered per version in app layer. */
  @Column({ type: "int" })
  ref!: number;

  @Column({ name: "dimension_text", type: "varchar", length: 500, default: "" })
  dimensionText!: string;

  @Column({ name: "min_value", type: "decimal", precision: 18, scale: 6, nullable: true })
  minValue!: string | null;

  @Column({ name: "max_value", type: "decimal", precision: 18, scale: 6, nullable: true })
  maxValue!: string | null;

  @Column({
    type: "enum",
    enum: ["printed", "limit_stack", "general_tolerance", "note_derived", "manual"],
    default: "manual",
  })
  source!: DimensionalRowSource;

  @Column({
    type: "enum",
    enum: ["high", "medium", "low", "manual"],
    default: "manual",
  })
  confidence!: DimensionalRowConfidence;

  @Column({ type: "boolean", default: false })
  locked!: boolean;

  @Column({ name: "extraction_meta_json", type: "json", nullable: true })
  extractionMetaJson!: Record<string, unknown> | null;

  @CreateDateColumn({ name: "created_at", type: "datetime", precision: 6 })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime", precision: 6 })
  updatedAt!: Date;
}
