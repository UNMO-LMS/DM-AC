import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from "typeorm";
import { SalesOrder } from "./SalesOrder";
import { Customer } from "./Customer";
import { InvoiceItem } from "./InvoiceItem";

@Entity("invoices")
@Index("UQ_invoice_xero_tenant_invoice", ["xeroTenantId", "xeroInvoiceId"], { unique: true })
@Index("IDX_invoice_sales_order", ["salesOrderId"])
export class Invoice {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "invoice_number", type: "varchar", length: 100 })
  invoiceNumber!: string;

  /** Document revision for PDF (separate from invoice number / shipment suffix). */
  @Column({ name: "revision_no", type: "varchar", length: 16, nullable: true, default: "01" })
  revisionNo!: string | null;

  @Column({ name: "sales_order_id", type: "int", nullable: true })
  salesOrderId!: number | null;

  @ManyToOne(() => SalesOrder, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "sales_order_id" })
  salesOrder!: SalesOrder | null;

  @Column({ name: "customer_id", type: "int", nullable: true })
  customerId!: number | null;

  @ManyToOne(() => Customer, { nullable: true })
  @JoinColumn({ name: "customer_id" })
  customer!: Customer | null;

  @Column({ name: "customer_name", type: "varchar", length: 255, nullable: true })
  customerName!: string | null;

  @Column({ name: "customer_email", type: "varchar", length: 255, nullable: true })
  customerEmail!: string | null;

  @Column({ name: "customer_phone", type: "varchar", length: 100, nullable: true })
  customerPhone!: string | null;

  @Column({ name: "customer_po", type: "varchar", length: 255, nullable: true })
  customerPo!: string | null;

  @Column({ name: "billing_address", type: "text", nullable: true })
  billingAddress!: string | null;

  @Column({ name: "shipping_address", type: "text", nullable: true })
  shippingAddress!: string | null;

  @Column({ name: "payment_terms", type: "varchar", length: 255, nullable: true })
  paymentTerms!: string | null;

  @Column({ name: "carrier_name", type: "varchar", length: 255, nullable: true })
  carrierName!: string | null;

  @Column({ name: "shipment_ref", type: "varchar", length: 255, nullable: true })
  shipmentRef!: string | null;

  @Column({ name: "issue_date", type: "date", nullable: true })
  issueDate!: string | null;

  @Column({ name: "due_date", type: "date", nullable: true })
  dueDate!: string | null;

  @Column({ type: "decimal", precision: 14, scale: 2, default: 0 })
  subtotal!: number;

  @Column({ name: "tax_amount", type: "decimal", precision: 14, scale: 2, default: 0 })
  taxAmount!: number;

  @Column({ name: "total_amount", type: "decimal", precision: 14, scale: 2, default: 0 })
  totalAmount!: number;

  @Column({ name: "amount_due", type: "decimal", precision: 14, scale: 2, default: 0 })
  amountDue!: number;

  @Column({ name: "amount_paid", type: "decimal", precision: 14, scale: 2, default: 0 })
  amountPaid!: number;

  /** Snapshot of latest Xero "Record payment" (not SI remittance bank details). */
  @Column({ name: "xero_payment_date", type: "date", nullable: true })
  xeroPaymentDate!: string | null;

  @Column({ name: "xero_payment_amount", type: "decimal", precision: 14, scale: 2, nullable: true })
  xeroPaymentAmount!: number | null;

  @Column({ name: "xero_payment_reference", type: "varchar", length: 255, nullable: true })
  xeroPaymentReference!: string | null;

  @Column({ name: "xero_payment_account", type: "varchar", length: 255, nullable: true })
  xeroPaymentAccount!: string | null;

  @Column({ name: "currency_code", type: "varchar", length: 10, nullable: true, default: "GBP" })
  currencyCode!: string | null;

  @Column({ type: "varchar", length: 50, nullable: true, default: "DRAFT" })
  status!: string | null;

  @Column({ name: "include_tax", type: "boolean", default: true })
  includeTax!: boolean;

  @Column({ name: "xero_tenant_id", type: "varchar", length: 255, nullable: true })
  xeroTenantId!: string | null;

  @Column({ name: "xero_invoice_id", type: "varchar", length: 255, nullable: true })
  xeroInvoiceId!: string | null;

  @Column({ name: "xero_invoice_number", type: "varchar", length: 255, nullable: true })
  xeroInvoiceNumber!: string | null;

  @Column({ name: "xero_reference", type: "varchar", length: 255, nullable: true })
  xeroReference!: string | null;

  @Column({ name: "xero_branding_theme", type: "varchar", length: 255, nullable: true })
  xeroBrandingTheme!: string | null;

  @Column({ name: "hs_hts_code", type: "varchar", length: 50, nullable: true })
  hsHtsCode!: string | null;

  @Column({ name: "eori_number", type: "varchar", length: 50, nullable: true, default: "GB044729115000" })
  eoriNumber!: string | null;

  @Column({ name: "country_of_origin", type: "varchar", length: 50, nullable: true, default: "UK" })
  countryOfOrigin!: string | null;

  @Column({ name: "sales_order_number", type: "varchar", length: 100, nullable: true })
  salesOrderNumber!: string | null;

  @Column({ name: "despatch_note_id", type: "int", nullable: true })
  despatchNoteId!: number | null;

  @Column({ name: "shipment_seq", type: "int", nullable: true })
  shipmentSeq!: number | null;

  @Column({ type: "text", nullable: true })
  notes!: string | null;

  @OneToMany(() => InvoiceItem, (item) => item.invoice, { cascade: true })
  items!: InvoiceItem[];

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
