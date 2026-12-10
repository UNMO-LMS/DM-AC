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
} from "typeorm";
import { PurchaseOrder } from "./PurchaseOrder";
import { GoodsReceiptItem } from "./GoodsReceiptItem";

@Entity({ name: "goods_receipts" })
@Index("IDX_goods_receipts_po_id", ["poId"])
export class GoodsReceipt {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "po_id", type: "int", nullable: true })
  poId!: number | null;

  @Column({ name: "job_id", type: "int", nullable: true })
  jobId!: number | null;

  @ManyToOne(() => PurchaseOrder, { onDelete: "CASCADE", nullable: true })
  @JoinColumn({ name: "po_id" })
  purchaseOrder!: PurchaseOrder | null;

  @Column({ name: "grn_number", type: "varchar", length: 80 })
  grnNumber!: string;

  @Column({ name: "lot_number", type: "varchar", length: 80, nullable: true })
  lotNumber!: string | null;

  @Column({ name: "received_date", type: "date", nullable: true })
  receivedDate!: string | null;

  @Column({ name: "received_by", type: "varchar", length: 120, nullable: true })
  receivedBy!: string | null;

  @Column({ name: "status", type: "varchar", length: 40, default: "Submitted" })
  status!: string;

  @Column({ name: "notes", type: "text", nullable: true })
  notes!: string | null;

  @Column({ name: "total_received_qty", type: "int", default: 0 })
  totalReceivedQty!: number;

  @Column({ name: "total_accepted_qty", type: "int", default: 0 })
  totalAcceptedQty!: number;

  @Column({ name: "total_rejected_qty", type: "int", default: 0 })
  totalRejectedQty!: number;

  @Column({ name: "attachments", type: "simple-json", nullable: true })
  attachments!: string[] | null;

  @OneToMany(() => GoodsReceiptItem, (item) => item.goodsReceipt, { cascade: true })
  items!: GoodsReceiptItem[];

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;
}
