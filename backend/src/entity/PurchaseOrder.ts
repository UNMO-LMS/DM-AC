import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn
} from "typeorm";
import { Vendor } from "./Vendor";
import { Customer } from "./Customer";
import { PurchaseOrderItem } from "./PurchaseOrderItem";
import { PurchaseComment } from "./PurchaseComment";
import { PurchaseAttachment } from "./PurchaseAttachment";
import { SalesOrder } from "./SalesOrder";
import { SalesOrderItemJob } from "./SalesOrderItemJob";
import { JobScheduleAssignment } from "./JobScheduleAssignment";

@Entity({ name: "purchase_orders" })
export class PurchaseOrder {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "po_number", length: 50 })
  poNumber!: string;

  @Column({ name: "vendor_id", type: "int", nullable: true })
  vendorId!: number | null;

  @ManyToOne(() => Vendor, { eager: true, nullable: true })
  @JoinColumn({ name: "vendor_id" })
  vendor!: Vendor | null;

  @Column({ name: "customer_id", type: "int", nullable: true })
  customerId!: number | null;

  @ManyToOne(() => Customer, { eager: true, nullable: true })
  @JoinColumn({ name: "customer_id" })
  customer!: Customer | null;

  @Column({ name: "created_date", type: "datetime" })
  createdDate!: Date;

  @Column({ name: "status", length: 50 })
  status!: string;

  @Column({ name: "po_type", length: 50 })
  poType!: string;

  @Column({ name: "receiving_status", length: 50, nullable: true })
  receivingStatus!: string | null;

  @Column({ name: "notes_to_vendor", type: "text", nullable: true })
  notesToVendor!: string | null;

  @Column({ name: "additional_note", type: "text", nullable: true })
  additionalNote!: string | null;

  @Column({ name: "shipping_cost", type: "decimal", precision: 10, scale: 2, default: 0 })
  shippingCost!: number;

  @Column({ name: "certifications_charge", type: "decimal", precision: 10, scale: 2, default: 0 })
  certificationsCharge!: number;

  @Column({ name: "certifications_title", type: "varchar", length: 255, nullable: true })
  certificationsTitle!: string | null;

  @Column({ name: "discount", type: "decimal", precision: 10, scale: 2, default: 0 })
  discount!: string;

  /** 'amount' (GBP) or 'percent'. */
  @Column({ name: "discount_type", type: "varchar", length: 20, default: "amount" })
  discountType!: string;

  /** User-entered value — GBP when type is amount, percent when type is percent. */
  @Column({ name: "discount_value", type: "decimal", precision: 10, scale: 2, default: 0 })
  discountValue!: number;

  @Column({ name: "tax", type: "decimal", precision: 10, scale: 2, default: 0 })
  tax!: string;

  @Column({ name: "received_quantity_total", type: "int", default: 0 })
  receivedQuantityTotal!: number;

  @Column({ name: "created_by_user_id", type: "int" })
  createdByUserId!: number;

  @Column({ name: "ship_to", type: "text", nullable: true })
  shipTo!: string | null;

  @Column({ name: "bill_to", type: "text", nullable: true })
  billTo!: string | null;

  @Column({ name: "lead_time_days", type: "int", nullable: true })
  leadTimeDays!: number | null;

  @Column({ name: "quote_ref", type: "varchar", length: 100, nullable: true })
  quoteRef!: string | null;

  @Column({ name: "currency_code", type: "varchar", length: 10, nullable: true })
  currencyCode!: string | null;

  @Column({ name: "priority", type: "varchar", length: 50, nullable: true })
  priority!: string | null;

  @Column({ name: "shipping_method", type: "varchar", length: 100, nullable: true })
  shippingMethod!: string | null;

  @Column({ name: "payment_terms", type: "varchar", length: 100, nullable: true })
  paymentTerms!: string | null;

  @Column({ name: "vendor_address", type: "text", nullable: true })
  vendorAddress!: string | null;

  @Column({ name: "vendor_phone", type: "varchar", length: 50, nullable: true })
  vendorPhone!: string | null;

  @Column({ name: "vendor_specialty", type: "varchar", length: 255, nullable: true })
  vendorSpecialty!: string | null;

  /** QuickBooks company (realm) Id when this PO is linked to QBO */
  @Column({ name: "quickbooks_realm_id", type: "varchar", length: 50, nullable: true })
  quickbooksRealmId!: string | null;

  /** QuickBooks PurchaseOrder entity Id */
  @Column({ name: "quickbooks_po_id", type: "varchar", length: 50, nullable: true })
  quickbooksPoId!: string | null;

  /** QBO SyncToken for sparse updates */
  @Column({ name: "quickbooks_po_sync_token", type: "varchar", length: 32, nullable: true })
  quickbooksPoSyncToken!: string | null;

  @Column({ name: "xero_tenant_id", type: "varchar", length: 255, nullable: true })
  xeroTenantId!: string | null;

  @Column({ name: "xero_po_id", type: "varchar", length: 255, nullable: true })
  xeroPoId!: string | null;

  @Column({ name: "xero_po_number", type: "varchar", length: 255, nullable: true })
  xeroPoNumber!: string | null;

  @Column({ name: "point_of_contact", length: 150, nullable: true })
  pointOfContact!: string | null;

  /** JSON array of required documentation option keys (e.g. ["certificate_of_conformity", "mill_test_certificate"]) */
  @Column({ name: "required_documentation", type: "text", nullable: true })
  requiredDocumentation!: string | null;

  /** When PO was created from a job shortage flow: link to the sales order and job */
  @Column({ name: "sales_order_id", type: "int", nullable: true })
  salesOrderId!: number | null;

  @Column({ name: "sales_order_item_job_id", type: "int", nullable: true })
  salesOrderItemJobId!: number | null;

  @ManyToOne(() => SalesOrder, { nullable: true })
  @JoinColumn({ name: "sales_order_id" })
  salesOrder!: SalesOrder | null;

  @ManyToOne(() => SalesOrderItemJob, { nullable: true })
  @JoinColumn({ name: "sales_order_item_job_id" })
  salesOrderItemJob!: SalesOrderItemJob | null;

  @Column({ name: "job_schedule_assignment_id", type: "int", nullable: true })
  jobScheduleAssignmentId!: number | null;

  @ManyToOne(() => JobScheduleAssignment, { nullable: true })
  @JoinColumn({ name: "job_schedule_assignment_id" })
  jobScheduleAssignment!: JobScheduleAssignment | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;

  @Column({ name: "include_tax", type: "boolean", default: true })
  includeTax!: boolean;

  @OneToMany(() => PurchaseOrderItem, (item) => item.purchaseOrder, { cascade: true })
  items!: PurchaseOrderItem[];

  @OneToMany(() => PurchaseComment, (c) => c.purchaseOrder, { cascade: true })
  comments!: PurchaseComment[];

  @OneToMany(() => PurchaseAttachment, (a) => a.purchaseOrder, { cascade: true })
  attachments!: PurchaseAttachment[];
}

