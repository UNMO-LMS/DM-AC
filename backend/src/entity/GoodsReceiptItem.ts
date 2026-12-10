import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { GoodsReceipt } from "./GoodsReceipt";
import { Item } from "./Item";

@Entity({ name: "goods_receipt_items" })
export class GoodsReceiptItem {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "goods_receipt_id", type: "int" })
  goodsReceiptId!: number;

  @ManyToOne(() => GoodsReceipt, (grn) => grn.items, { onDelete: "CASCADE" })
  @JoinColumn({ name: "goods_receipt_id" })
  goodsReceipt!: GoodsReceipt;

  @Column({ name: "po_item_id", type: "int", nullable: true })
  poItemId!: number | null;

  @Column({ name: "item_id", type: "int", nullable: true })
  itemId!: number | null;

  @ManyToOne(() => Item, { nullable: true })
  @JoinColumn({ name: "item_id" })
  item!: Item | null;

  @Column({ name: "ordered_qty", type: "int", default: 0 })
  orderedQty!: number;

  @Column({ name: "received_qty", type: "int", default: 0 })
  receivedQty!: number;

  @Column({ name: "accepted_qty", type: "int", default: 0 })
  acceptedQty!: number;

  @Column({ name: "rejected_qty", type: "int", default: 0 })
  rejectedQty!: number;

  @Column({ name: "remaining_qty", type: "decimal", precision: 10, scale: 2, default: 0 })
  remainingQty!: number;

  @Column({ name: "ownership_source", type: "varchar", length: 32, nullable: true })
  ownershipSource!: "warehouse" | "customer_free_issue" | "blank_po_replacement" | null;

  @Column({ name: "quality_status", type: "varchar", length: 30, nullable: true })
  qualityStatus!: string | null;

  @Column({ name: "issue_notes", type: "text", nullable: true })
  issueNotes!: string | null;

  @Column({ name: "expected_remaining_date", type: "date", nullable: true })
  expectedRemainingDate!: string | null;

  @Column({ name: "attachments", type: "simple-json", nullable: true })
  attachments!: string[] | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;
}
