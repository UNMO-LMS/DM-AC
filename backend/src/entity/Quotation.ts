import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  OneToMany,
  UpdateDateColumn,
  JoinColumn,
} from "typeorm";
import { Customer } from "./Customer";
import { SalesOrder } from "./SalesOrder";
import { QuotationComment } from "./QuotationComment";
import { QuotationItem } from "./QuotationItem";
import { RFQ } from "./RFQ";

@Entity("quotations")
export class Quotation {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ length: 50, unique: true })
  quotation_number!: string;

  @Column({ nullable: true })
  customer_id!: number;

  @ManyToOne(() => Customer, (customer) => customer.id)
  @JoinColumn({ name: "customer_id" })
  customer!: Customer;

  @Column({ nullable: true })
  customer_name!: string;

  @Column({ nullable: true })
  customer_phone!: string;

  @Column({ name: "customer_contact", nullable: true, length: 150 })
  customer_contact!: string | null;

  @Column({ nullable: true })
  customer_email!: string;

  @Column({ nullable: true })
  customer_address!: string;

  @Column({ nullable: true })
  shipping_method!: string;

  @Column({ nullable: true })
  payment_terms!: string;

  @Column({ type: "text", nullable: true })
  customer_notes!: string;

  @Column({ nullable: true })
  customer_po!: string;

  @Column({ name: "rfq_id", type: "int", nullable: true })
  rfq_id!: number | null;

  @ManyToOne(() => RFQ, { nullable: true })
  @JoinColumn({ name: "rfq_id" })
  rfq!: RFQ | null;

  @Column({ nullable: true })
  status!: string;

  /** When false, workflow will not auto-change status (user took manual control). */
  @Column({ name: "auto_status_enabled", type: "boolean", default: true })
  auto_status_enabled!: boolean;

  @Column({ nullable: true })
  priority!: string;

  @Column({ name: "quotation_type", type: "varchar", length: 30, default: "calculator" })
  quotation_type!: string;

  /**
   * When true, calculator BOM lines use Round/Hollow/Billet formula pricing on pieces.
   * When false (default for legacy rows), keep bom.unitPrice × qtyPerUnit.
   * PDF / reopen use stored line totals when true — never silent recompute.
   */
  @Column({ name: "use_material_formula_pricing", type: "boolean", default: false })
  use_material_formula_pricing!: boolean;

  @Column({ nullable: true })
  currency_code!: string;

  @Column({ nullable: true })
  customer_tier!: string;

  @Column({ nullable: true })
  sales_person!: string;

  @Column({ nullable: true })
  lead_time!: string;

  @Column({ nullable: true })
  last_modified_by!: string;

  @Column({ nullable: true })
  expiration_date!: string;

  @Column({ nullable: true })
  quoted_date!: string;

  @Column({ nullable: true })
  low_priority_date!: string;

  @Column({ nullable: true })
  moderate_priority_date!: string;

  @Column({ nullable: true })
  high_priority_date!: string;

  @Column({ type: "decimal", precision: 10, scale: 2, nullable: true })
  subtotal!: number | null;

  @Column({ name: "include_tax", type: "boolean", default: false })
  include_tax!: boolean;

  @Column({ name: "markup_percent", type: "decimal", precision: 10, scale: 2, default: 0 })
  markup_percent!: number;

  @Column({ type: "decimal", precision: 10, scale: 2, nullable: true })
  tax_amount!: number | null;

  @Column({ type: "decimal", precision: 10, scale: 2, nullable: true })
  total_amount!: number | null;

  @Column({ type: "decimal", precision: 10, scale: 2, default: 0 })
  shipping_cost!: number;

  /** per_shipment = rate × line count; overall = single flat rate for the quote */
  @Column({ name: "shipping_cost_mode", type: "varchar", length: 20, default: "per_shipment" })
  shipping_cost_mode!: string;

  @Column({ type: "decimal", precision: 10, scale: 2, default: 0 })
  certifications_charge!: number;

  /** per_item = rate × line count; overall = single flat fee for the quote */
  @Column({
    name: "certifications_charge_mode",
    type: "varchar",
    length: 20,
    default: "per_item",
  })
  certifications_charge_mode!: string;

  @Column({ type: "varchar", length: 255, nullable: true })
  certifications_title!: string | null;

  /** Resolved GBP discount subtracted from totals / shown on PDF. */
  @Column({ type: "decimal", precision: 10, scale: 2, default: 0 })
  discount!: number;

  /** 'amount' (GBP) or 'percent'. */
  @Column({ name: "discount_type", type: "varchar", length: 20, default: "amount" })
  discount_type!: string;

  /** User-entered value — GBP when type is amount, percent when type is percent. */
  @Column({ name: "discount_value", type: "decimal", precision: 10, scale: 2, default: 0 })
  discount_value!: number;

  @Column({ type: "text", nullable: true })
  attachments!: string | null;

  @Column({ name: "sales_order_id", type: "int", nullable: true })
  sales_order_id!: number | null;

  @ManyToOne(() => SalesOrder, { nullable: true })
  @JoinColumn({ name: "sales_order_id" })
  salesOrder!: SalesOrder | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  @OneToMany(() => QuotationComment, (comment) => comment.quotation)
  comments!: QuotationComment[];
  @OneToMany(() => QuotationItem, (item) => item.quotation)
  items!: QuotationItem[];
}


