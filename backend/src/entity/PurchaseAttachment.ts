import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn
} from "typeorm";
import { PurchaseOrder } from "./PurchaseOrder";

@Entity({ name: "po_attachments" })
export class PurchaseAttachment {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "po_id", type: "int" })
  poId!: number;

  @ManyToOne(() => PurchaseOrder, (po) => po.attachments, { onDelete: "CASCADE" })
  @JoinColumn({ name: "po_id" })
  purchaseOrder!: PurchaseOrder;

  @Column({ name: "file_name", type: "varchar", length: 255 })
  fileName!: string;

  @Column({ name: "file_size", type: "varchar", length: 50, nullable: true })
  fileSize!: string | null;

  @Column({ name: "uploaded_by_user_id", type: "int" })
  uploadedByUserId!: number;

  @Column({ name: "file_path", type: "varchar", length: 500 })
  filePath!: string;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;
}

