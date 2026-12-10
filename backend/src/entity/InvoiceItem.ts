import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from "typeorm";
import { Invoice } from "./Invoice";

@Entity("invoice_items")
@Index("IDX_invoice_items_invoice_id", ["invoiceId"])
export class InvoiceItem {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "invoice_id", type: "int" })
  invoiceId!: number;

  @ManyToOne(() => Invoice, (inv) => inv.items, { onDelete: "CASCADE" })
  @JoinColumn({ name: "invoice_id" })
  invoice!: Invoice;

  @Column({ name: "line_number", type: "int", default: 1 })
  lineNumber!: number;

  @Column({ name: "product", type: "varchar", length: 255, nullable: true })
  product!: string | null;

  @Column({ type: "text", nullable: true })
  description!: string | null;

  @Column({ type: "decimal", precision: 14, scale: 4, default: 1 })
  quantity!: number;

  @Column({ type: "varchar", length: 50, nullable: true, default: "ea" })
  unit!: string | null;

  @Column({ name: "unit_price", type: "decimal", precision: 14, scale: 4, default: 0 })
  unitPrice!: number;

  @Column({ type: "decimal", precision: 14, scale: 4, default: 0 })
  discount!: number;

  @Column({ name: "account_code", type: "varchar", length: 50, nullable: true })
  accountCode!: string | null;

  @Column({ name: "tax_rate", type: "varchar", length: 100, nullable: true })
  taxRate!: string | null;

  @Column({ name: "tax_amount", type: "decimal", precision: 14, scale: 4, default: 0 })
  taxAmount!: number;

  @Column({ type: "varchar", length: 100, nullable: true })
  region!: string | null;

  @Column({ type: "varchar", length: 100, nullable: true })
  project!: string | null;

  @Column({ type: "decimal", precision: 14, scale: 4, default: 0 })
  subtotal!: number;

  @Column({ name: "item_id", type: "int", nullable: true })
  itemId!: number | null;

  @Column({ name: "xero_item_id", type: "varchar", length: 255, nullable: true })
  xeroItemId!: string | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
