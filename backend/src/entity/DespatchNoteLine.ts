import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
} from "typeorm";
import { DespatchNote } from "./DespatchNote";
import { SalesOrderItem } from "./SalesOrderItem";

@Entity("despatch_note_lines")
@Index("IDX_DNL_DESPATCH_NOTE", ["despatchNoteId"])
export class DespatchNoteLine {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "despatch_note_id", type: "int" })
  despatchNoteId!: number;

  @ManyToOne(() => DespatchNote, { onDelete: "CASCADE" })
  @JoinColumn({ name: "despatch_note_id" })
  despatchNote?: DespatchNote;

  @Column({ name: "sales_order_item_id", type: "int" })
  salesOrderItemId!: number;

  @ManyToOne(() => SalesOrderItem, { onDelete: "CASCADE" })
  @JoinColumn({ name: "sales_order_item_id" })
  salesOrderItem?: SalesOrderItem;

  @Column({ name: "quantity_shipped", type: "decimal", precision: 12, scale: 3 })
  quantityShipped!: number;

  @Column({ name: "unit", type: "varchar", length: 32, nullable: true })
  unit!: string | null;
}
