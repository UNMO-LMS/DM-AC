import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn
} from "typeorm";
import { PurchaseOrder } from "./PurchaseOrder";

@Entity({ name: "purchase_order_items" })
@Index("idx_po_items_po_id", ["poId"])
export class PurchaseOrderItem {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "po_id", type: "int" })
  poId!: number;

  @ManyToOne(() => PurchaseOrder, (po) => po.items, { onDelete: "CASCADE" })
  @JoinColumn({ name: "po_id" })
  purchaseOrder!: PurchaseOrder;

  @Column({ name: "item_number", type: "varchar", length: 100 })
  itemNumber!: string;

  @Column({ name: "item_description", type: "varchar", length: 255 })
  itemDescription!: string;

  @Column({ name: "unit_price", type: "decimal", precision: 10, scale: 2 })
  unitPrice!: number;

  @Column({ name: "order_quantity", type: "int" })
  orderQuantity!: number;

  @Column({ name: "pieces", type: "int" })
  pieces!: number;

  @Column({ name: "subtotal", type: "decimal", precision: 12, scale: 2 })
  subtotal!: number;

  @Column({ name: "accounting_code", type: "varchar", length: 100, nullable: true })
  accountingCode!: string | null;

  @Column({ name: "item_notes", type: "text", nullable: true })
  itemNotes!: string | null;

  @Column({ name: "expected_receive_date", type: "date", nullable: true })
  expectedReceiveDate!: string | null;

  @Column({ name: "add_to_calendar", type: "tinyint", width: 1, default: 0 })
  addToCalendar!: number;

  @Column({ name: "calendar_event_id", type: "int", nullable: true })
  calendarEventId!: number | null;

  @Column({ name: "parent_item_id", type: "int", nullable: true })
  parentItemId!: number | null;

  // ===============================
  // Master Item Catalog Link
  // ===============================

  @Column({ name: "item_id", type: "int", nullable: true })
  itemId!: number | null;

  @Column({ name: "standard_order_quantity", type: "int", nullable: true, default: 0 })
  standardOrderQuantity!: number | null;

  @Column({ name: "min_order_quantity", type: "int", nullable: true, default: 0 })
  minOrderQuantity!: number | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;
}
