import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { QualityInspection } from "./QualityInspection";

@Entity("quality_inspection_checklist")
export class QualityInspectionChecklist {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "inspection_id", type: "int" })
  inspectionId!: number;

  @ManyToOne(() => QualityInspection, (inspection) => inspection.checklistItems, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "inspection_id" })
  inspection!: QualityInspection;

  @Column({ name: "checklist_item_name", length: 255 })
  checklistItemName!: string;

  @Column({
    type: "enum",
    enum: ["Yes/No", "Measurement", "Text", "File"],
    name: "checklist_item_type",
  })
  checklistItemType!: string;

  @Column({ type: "text", nullable: true })
  requirement!: string | null;

  @Column({ type: "text", nullable: true })
  result!: string | null;

  @Column({ type: "boolean", default: false })
  passed!: boolean;

  @Column({ type: "text", nullable: true })
  notes!: string | null;

  @Column({ type: "int", default: 0 })
  sequence!: number;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;
}

