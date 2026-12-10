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
  Unique,
} from "typeorm";
import { JobDimensionalPlan } from "./JobDimensionalPlan";
import { User } from "./User";
import { JobDimensionalPlanRow } from "./JobDimensionalPlanRow";
import { JobDimensionalClickRegion } from "./JobDimensionalClickRegion";
import { JobDimensionalExtractionRun } from "./JobDimensionalExtractionRun";
import type {
  DimensionalDrawingAttachmentRef,
  DimensionalPlanVersionStatus,
} from "./dimensionalInspection.types";

/** Set to `'DRAFT'` on the single draft version; `NULL` on finalized versions (enforces one draft per plan in MySQL). */
export const DIMENSIONAL_DRAFT_SLOT = "DRAFT" as const;

@Entity("job_dimensional_plan_versions")
@Unique("UQ_DIM_VERSION_NO", ["planId", "versionNo"])
@Unique("UQ_DIM_ONE_DRAFT", ["planId", "draftSlot"])
@Index("IDX_DIM_VERSION_PLAN", ["planId"])
@Index("IDX_DIM_VERSION_STATUS", ["status"])
export class JobDimensionalPlanVersion {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "plan_id", type: "int" })
  planId!: number;

  @ManyToOne(() => JobDimensionalPlan, (p) => p.versions, { onDelete: "CASCADE" })
  @JoinColumn({ name: "plan_id" })
  plan!: JobDimensionalPlan;

  @Column({ name: "version_no", type: "int" })
  versionNo!: number;

  @Column({
    type: "enum",
    enum: ["draft", "final"],
    default: "draft",
  })
  status!: DimensionalPlanVersionStatus;

  @Column({ name: "draft_slot", type: "varchar", length: 8, nullable: true })
  draftSlot!: string | null;

  @Column({ name: "drawing_attachment_ref", type: "json", nullable: true })
  drawingAttachmentRef!: DimensionalDrawingAttachmentRef | null;

  @Column({ name: "drawing_page", type: "int", default: 1 })
  drawingPage!: number;

  @Column({ name: "drawing_file_path", type: "varchar", length: 512, nullable: true })
  drawingFilePath!: string | null;

  @Column({ name: "drawing_file_sha256", type: "char", length: 64, nullable: true })
  drawingFileSha256!: string | null;

  /** Units from title block; no server default — required before finalize (enforced in app layer). */
  @Column({ type: "varchar", length: 16, nullable: true })
  units!: string | null;

  @Column({ name: "header_snapshot_json", type: "json", nullable: true })
  headerSnapshotJson!: Record<string, unknown> | null;

  @Column({ name: "source_supersedes_version_id", type: "int", nullable: true })
  sourceSupersedesVersionId!: number | null;

  @ManyToOne(() => JobDimensionalPlanVersion, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "source_supersedes_version_id" })
  sourceSupersedesVersion!: JobDimensionalPlanVersion | null;

  @Column({ name: "finalized_at", type: "datetime", precision: 6, nullable: true })
  finalizedAt!: Date | null;

  @Column({ name: "finalized_by_user_id", type: "int", nullable: true })
  finalizedByUserId!: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "finalized_by_user_id" })
  finalizedByUser!: User | null;

  @Column({ name: "pdf_path", type: "varchar", length: 512, nullable: true })
  pdfPath!: string | null;

  @Column({ name: "pdf_generated_at", type: "datetime", precision: 6, nullable: true })
  pdfGeneratedAt!: Date | null;

  @CreateDateColumn({ name: "created_at", type: "datetime", precision: 6 })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime", precision: 6 })
  updatedAt!: Date;

  @OneToMany(() => JobDimensionalPlanRow, (r) => r.planVersion)
  rows!: JobDimensionalPlanRow[];

  @OneToMany(() => JobDimensionalClickRegion, (c) => c.planVersion)
  clickRegions!: JobDimensionalClickRegion[];

  @OneToMany(() => JobDimensionalExtractionRun, (r) => r.planVersion)
  extractionRuns!: JobDimensionalExtractionRun[];
}
