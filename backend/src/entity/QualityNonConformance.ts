import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { QualityInspection } from "./QualityInspection";

@Entity("quality_non_conformances")
export class QualityNonConformance {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "inspection_id", type: "int" })
  inspectionId!: number;

  @ManyToOne(() => QualityInspection, (inspection) => inspection.nonConformances, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "inspection_id" })
  inspection!: QualityInspection;

  @Column({
    type: "enum",
    enum: ["Critical", "Major", "Minor"],
    name: "defect_type",
  })
  defectType!: string;

  @Column({ name: "defect_description", type: "text" })
  defectDescription!: string;

  @Column({ name: "defect_location", length: 255, nullable: true })
  defectLocation!: string | null;

  @Column({ name: "quantity_affected", type: "int", default: 0 })
  quantityAffected!: number;

  @Column({ name: "root_cause", type: "text", nullable: true })
  rootCause!: string | null;

  @Column({ name: "corrective_action", type: "text", nullable: true })
  correctiveAction!: string | null;

  @Column({
    type: "enum",
    enum: ["Open", "In Progress", "Resolved", "Closed"],
    default: "Open",
  })
  status!: string;

  @Column({ name: "assigned_to", length: 255, nullable: true })
  assignedTo!: string | null;

  @Column({ name: "resolution_date", type: "datetime", nullable: true })
  resolutionDate!: Date | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;
}

