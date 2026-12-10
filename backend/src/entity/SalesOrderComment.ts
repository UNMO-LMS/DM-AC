import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn
} from "typeorm";
import { SalesOrder } from "./SalesOrder";

@Entity("sales_order_comments")
export class SalesOrderComment {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => SalesOrder, (order) => order.comments, { onDelete: "CASCADE" })
  @JoinColumn({ name: "sales_order_id" })
  salesOrder!: SalesOrder;

  @Column({ type: "text" })
  comment!: string;

  @Column()
  created_by!: string;

  @Column({ type: "text", nullable: true })
  attachment_path?: string | null;

  @CreateDateColumn()
  createdAt!: Date;
}
