import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  CreateDateColumn,
  UpdateDateColumn,
  JoinColumn,
} from "typeorm";
import { Customer } from "./Customer";
import { Quotation } from "./Quotation";
import { SalesOrderItem } from "./SalesOrderItem";
import { SalesOrderComment } from "./SalesOrderComment";

@Entity("sales_orders")
export class SalesOrder {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ unique: true })
  sales_order_number!: string;

  @Column({ name: "customer_id", type: "int", nullable: true })
  customer_id!: number | null;

  @ManyToOne(() => Customer, (customer) => customer.salesOrders)
  @JoinColumn({ name: "customer_id" })
  customer!: Customer;

  @Column({ nullable: true })
  customer_name!: string;

  @Column({ nullable: true })
  customer_phone!: string;

  @Column({ nullable: true })
  customer_email!: string;

  @Column({ nullable: true })
  customer_address!: string;

  @Column({ nullable: true })
  customer_contact!: string;

  @Column({ nullable: true })
  shipping_method!: string;

  @Column({ nullable: true })
  payment_terms!: string;

  @Column({ nullable: true })
  customer_po!: string;

  /** User-defined invoice number stem for shipment invoices (e.g. INV-79911 → INV-79911-1, -2). */
  @Column({ name: "shipment_invoice_number_base", type: "varchar", length: 100, nullable: true })
  shipmentInvoiceNumberBase!: string | null;

  @Column({ type: "text", nullable: true })
  customer_notes!: string;

  @Column({ nullable: true })
  status!: string;

  @Column({ nullable: true })
  priority!: string;

  @Column({ nullable: true })
  payment_status!: string;

  @Column({ nullable: true })
  shipped_status!: string;

  @Column({ nullable: true })
  currency_code!: string;

  @Column({ nullable: true })
  customer_tier!: string;

  @Column({ nullable: true })
  sales_person!: string;

  @Column({ type: "decimal", precision: 10, scale: 2, default: 0 })
  subtotal!: number;

  @Column({ type: "decimal", precision: 10, scale: 2, default: 0 })
  tax_amount!: number;

  @Column({ type: "decimal", precision: 10, scale: 2, default: 0 })
  total_amount!: number;

  @Column({ type: "decimal", precision: 10, scale: 2, default: 0 })
  shipping_cost!: number;

  /** per_shipment = rate × line count; overall = single flat rate for the order */
  @Column({ name: "shipping_cost_mode", type: "varchar", length: 20, default: "per_shipment" })
  shipping_cost_mode!: string;

  @Column({ type: "decimal", precision: 10, scale: 2, default: 0 })
  certifications_charge!: number;

  /** per_item = rate × line count; overall = single flat fee for the order */
  @Column({ name: "certifications_charge_mode", type: "varchar", length: 20, default: "overall" })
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

  // General attachments stored in uploads/ (not item specific)
  @Column({ type: "text", nullable: true })
  attachments!: string | null;

  @Column({ name: "quotation_id", type: "int", nullable: true })
  quotation_id!: number | null;

  @Column({ name: "use_material_formula_pricing", type: "boolean", default: false })
  use_material_formula_pricing!: boolean;

  @Column({ name: "is_blank_so", type: "boolean", default: false })
  is_blank_so!: boolean;

  @ManyToOne(() => Quotation, { nullable: true })
  @JoinColumn({ name: "quotation_id" })
  quotation!: Quotation | null;

  @OneToMany(() => SalesOrderItem, (item) => item.salesOrder, { cascade: true })
  items!: SalesOrderItem[];

  @OneToMany(() => SalesOrderComment, (comment) => comment.salesOrder, { cascade: true })
  comments!: SalesOrderComment[];

  // order-level attachments can be fetched from item attachments; keeping model lean

  @Column({ type: "boolean", default: true })
  include_tax!: boolean;

  @Column({ name: "quickbooks_realm_id", type: "varchar", length: 50, nullable: true })
  quickbooksRealmId!: string | null;

  @Column({ name: "quickbooks_sales_order_id", type: "varchar", length: 50, nullable: true })
  quickbooksSalesOrderId!: string | null;

  @Column({ name: "quickbooks_so_sync_token", type: "varchar", length: 32, nullable: true })
  quickbooksSoSyncToken!: string | null;

  @Column({ name: "quickbooks_total_amt", type: "decimal", precision: 14, scale: 2, nullable: true })
  quickbooksTotalAmt!: string | null;

  @Column({ name: "quickbooks_balance", type: "decimal", precision: 14, scale: 2, nullable: true })
  quickbooksBalance!: string | null;

  @Column({ name: "quickbooks_remote_updated_at", type: "datetime", nullable: true })
  quickbooksRemoteUpdatedAt!: Date | null;

  @Column({ name: "quickbooks_invoice_id", type: "varchar", length: 50, nullable: true })
  quickbooksInvoiceId!: string | null;

  @Column({ name: "quickbooks_invoice_doc_number", type: "varchar", length: 100, nullable: true })
  quickbooksInvoiceDocNumber!: string | null;

  @Column({ name: "xero_tenant_id", type: "varchar", length: 255, nullable: true })
  xeroTenantId!: string | null;

  @Column({ name: "xero_invoice_id", type: "varchar", length: 255, nullable: true })
  xeroInvoiceId!: string | null;

  @Column({ name: "xero_invoice_number", type: "varchar", length: 255, nullable: true })
  xeroInvoiceNumber!: string | null;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
