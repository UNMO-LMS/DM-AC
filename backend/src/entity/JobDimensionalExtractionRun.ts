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
import type { DimensionalExtractionMode, DimensionalExtractionRunStatus } from "./dimensionalInspection.types";

@Entity("job_dimensional_extraction_runs")
@Index("IDX_DIM_EXTRACT_VERSION", ["planVersionId"])
@Index("IDX_DIM_EXTRACT_STATUS", ["status"])
export class JobDimensionalExtractionRun {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "plan_version_id", type: "int" })
  planVersionId!: number;

  @ManyToOne(() => JobDimensionalPlanVersion, (v) => v.extractionRuns, { onDelete: "CASCADE" })
  @JoinColumn({ name: "plan_version_id" })
  planVersion!: JobDimensionalPlanVersion;

  @Column({
    type: "enum",
    enum: ["pending", "running", "completed", "failed"],
    default: "pending",
  })
  status!: DimensionalExtractionRunStatus;

  @Column({
    type: "enum",
    enum: ["text_layer", "ocr_whole", "click_ocr"],
  })
  mode!: DimensionalExtractionMode;

  @Column({ type: "int", nullable: true })
  dpi!: number | null;

  @Column({ name: "drawing_page", type: "int", nullable: true })
  drawingPage!: number | null;

  @Column({ name: "stats_json", type: "json", nullable: true })
  statsJson!: Record<string, unknown> | null;

  @Column({ name: "log_json", type: "json", nullable: true })
  logJson!: Record<string, unknown> | null;

  @Column({ name: "started_at", type: "datetime", precision: 6, nullable: true })
  startedAt!: Date | null;

  @Column({ name: "completed_at", type: "datetime", precision: 6, nullable: true })
  completedAt!: Date | null;

  @CreateDateColumn({ name: "created_at", type: "datetime", precision: 6 })
  createdAt!: Date;
}
