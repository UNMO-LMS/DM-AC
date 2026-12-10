import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { QualityInspection } from "./QualityInspection";

@Entity("quality_inspection_tests")
export class QualityInspectionTest {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "inspection_id", type: "int" })
  inspectionId!: number;

  @ManyToOne(() => QualityInspection, (inspection) => inspection.tests, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "inspection_id" })
  inspection!: QualityInspection;

  @Column({ name: "test_name", length: 255 })
  testName!: string;

  @Column({ name: "test_type", length: 100, nullable: true })
  testType!: string | null;

  @Column({ type: "text", nullable: true })
  specification!: string | null;

  @Column({ name: "measured_value", type: "text", nullable: true })
  measuredValue!: string | null;

  @Column({ length: 50, nullable: true })
  unit!: string | null;

  @Column({ type: "text", nullable: true })
  tolerance!: string | null;

  @Column({
    type: "enum",
    enum: ["Pass", "Fail", "Within Tolerance", "Out of Tolerance"],
    nullable: true,
  })
  result!: string | null;

  @Column({ type: "text", nullable: true })
  notes!: string | null;

  @Column({ type: "int", default: 0 })
  sequence!: number;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;
}

