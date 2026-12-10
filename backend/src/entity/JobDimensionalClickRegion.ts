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

/** Click-to-OCR region stored in PDF user space (points), not pixels. */
@Entity("job_dimensional_click_regions")
@Index("IDX_DIM_CLICK_VERSION", ["planVersionId"])
export class JobDimensionalClickRegion {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "plan_version_id", type: "int" })
  planVersionId!: number;

  @ManyToOne(() => JobDimensionalPlanVersion, (v) => v.clickRegions, { onDelete: "CASCADE" })
  @JoinColumn({ name: "plan_version_id" })
  planVersion!: JobDimensionalPlanVersion;

  @Column({ name: "plan_row_id", type: "int", nullable: true })
  planRowId!: number | null;

  @ManyToOne(() => JobDimensionalPlanRow, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "plan_row_id" })
  planRow!: JobDimensionalPlanRow | null;

  @Column({ type: "int" })
  page!: number;

  @Column({ name: "rect_x", type: "decimal", precision: 12, scale: 4 })
  rectX!: string;

  @Column({ name: "rect_y", type: "decimal", precision: 12, scale: 4 })
  rectY!: string;

  @Column({ name: "rect_width", type: "decimal", precision: 12, scale: 4 })
  rectWidth!: string;

  @Column({ name: "rect_height", type: "decimal", precision: 12, scale: 4 })
  rectHeight!: string;

  @Column({ type: "varchar", length: 120, nullable: true })
  purpose!: string | null;

  @CreateDateColumn({ name: "created_at", type: "datetime", precision: 6 })
  createdAt!: Date;
}
