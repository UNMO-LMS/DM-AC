import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn
} from "typeorm";
import { PurchaseOrder } from "./PurchaseOrder";

@Entity({ name: "purchase_comments" })
export class PurchaseComment {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "po_id", type: "int" })
  poId!: number;

  @ManyToOne(() => PurchaseOrder, (po) => po.comments, { onDelete: "CASCADE" })
  @JoinColumn({ name: "po_id" })
  purchaseOrder!: PurchaseOrder;

  @Column({ name: "comment_text", type: "text" })
  commentText!: string;

  @Column({ name: "commented_by_user_id", type: "int" })
  commentedByUserId!: number;

  @Column({ name: "attachment_path", type: "text", nullable: true })
  attachmentPath?: string | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;
}

