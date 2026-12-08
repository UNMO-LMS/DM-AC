import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Index,
} from "typeorm";
import { DespatchNote } from "./DespatchNote";

@Entity("despatch_note_histories")
@Index("IDX_DNH_DESPATCH_NOTE", ["despatchNoteId"])
@Index("IDX_DNH_SALES_ORDER", ["salesOrderId"])
export class DespatchNoteHistory {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "despatch_note_id", type: "int" })
  despatchNoteId!: number;

  @ManyToOne(() => DespatchNote, { onDelete: "CASCADE" })
  @JoinColumn({ name: "despatch_note_id" })
  despatchNote?: DespatchNote;

  @Column({ name: "sales_order_id", type: "int" })
  salesOrderId!: number;

  @Column({ name: "version", type: "int" })
  version!: number;

  /** Document revision at the time of this snapshot (for reuse protection). */
  @Column({ name: "revision_no", type: "varchar", length: 16, nullable: true })
  revisionNo!: string | null;

  @Column({ name: "box_dimensions_text", type: "varchar", length: 255, nullable: true })
  boxDimensionsText!: string | null;

  @Column({ name: "package_length", type: "varchar", length: 50, nullable: true })
  packageLength!: string | null;

  @Column({ name: "package_width", type: "varchar", length: 50, nullable: true })
  packageWidth!: string | null;

  @Column({ name: "package_height", type: "varchar", length: 50, nullable: true })
  packageHeight!: string | null;

  @Column({ name: "package_weight", type: "varchar", length: 50, nullable: true })
  packageWeight!: string | null;

  @Column({ name: "notes", type: "text", nullable: true })
  notes!: string | null;

  @Column({ name: "items_snapshot", type: "longtext", nullable: true })
  itemsSnapshot!: string | null;

  @Column({ name: "updated_by_user_id", type: "int", nullable: true })
  updatedByUserId!: number | null;

  @Column({ name: "updated_by_name", type: "varchar", length: 255, nullable: true })
  updatedByName!: string | null;

  @Column({ name: "summary", type: "varchar", length: 500, nullable: true })
  summary!: string | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;
}
