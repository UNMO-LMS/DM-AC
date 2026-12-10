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
import { SalesOrder } from "./SalesOrder";

@Entity("despatch_notes")
@Index("IDX_DN_SALES_ORDER", ["salesOrderId"])
export class DespatchNote {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "sales_order_id", type: "int" })
  salesOrderId!: number;

  @ManyToOne(() => SalesOrder, { onDelete: "CASCADE" })
  @JoinColumn({ name: "sales_order_id" })
  salesOrder?: SalesOrder;

  @Column({ name: "despatch_number", type: "varchar", length: 100 })
  despatchNumber!: string;

  @Column({ name: "customer_name", type: "varchar", length: 255, nullable: true })
  customerName!: string | null;

  @Column({ name: "customer_po", type: "varchar", length: 255, nullable: true })
  customerPo!: string | null;

  @Column({ name: "sales_order_number", type: "varchar", length: 100, nullable: true })
  salesOrderNumber!: string | null;

  @Column({ name: "shipping_address", type: "text", nullable: true })
  shippingAddress!: string | null;

  @Column({ name: "package_length", type: "varchar", length: 50, nullable: true })
  packageLength!: string | null;

  @Column({ name: "package_width", type: "varchar", length: 50, nullable: true })
  packageWidth!: string | null;

  @Column({ name: "package_height", type: "varchar", length: 50, nullable: true })
  packageHeight!: string | null;

  @Column({ name: "package_weight", type: "varchar", length: 50, nullable: true })
  packageWeight!: string | null;

  @Column({ name: "box_dimensions_text", type: "varchar", length: 255, nullable: true })
  boxDimensionsText!: string | null;

  @Column({ name: "notes", type: "text", nullable: true })
  notes!: string | null;

  @Column({ name: "version", type: "int", default: 1 })
  version!: number;

  /** Document revision shown on PDF (editable; separate from internal version history). */
  @Column({ name: "revision_no", type: "varchar", length: 16, nullable: true, default: "01" })
  revisionNo!: string | null;

  /** 1-based shipment index on this sales order (DN-01-SO0081). */
  @Column({ name: "shipment_seq", type: "int", nullable: true })
  shipmentSeq!: number | null;

  @Column({ name: "created_by_user_id", type: "int", nullable: true })
  createdByUserId!: number | null;

  @Column({ name: "created_by_name", type: "varchar", length: 255, nullable: true })
  createdByName!: string | null;

  @Column({ name: "updated_by_user_id", type: "int", nullable: true })
  updatedByUserId!: number | null;

  @Column({ name: "updated_by_name", type: "varchar", length: 255, nullable: true })
  updatedByName!: string | null;

  @Column({ name: "signature_kind", type: "varchar", length: 16, nullable: true })
  signatureKind!: "drawn" | "typed" | null;

  @Column({ name: "signature_payload", type: "longtext", nullable: true })
  signaturePayload!: string | null;

  @Column({ name: "signature_display_name", type: "varchar", length: 255, nullable: true })
  signatureDisplayName!: string | null;

  @Column({ name: "signed_by_user_id", type: "int", nullable: true })
  signedByUserId!: number | null;

  @Column({ name: "signed_at", type: "datetime", nullable: true })
  signedAt!: Date | null;

  /** Frozen at invoice-charge confirm (Issue 2). NULL = legacy recompute from SO. */
  @Column({ name: "resolved_shipping_amount", type: "decimal", precision: 14, scale: 2, nullable: true })
  resolvedShippingAmount!: number | null;

  @Column({ name: "resolved_certifications_amount", type: "decimal", precision: 14, scale: 2, nullable: true })
  resolvedCertificationsAmount!: number | null;

  @Column({ name: "resolved_discount_amount", type: "decimal", precision: 14, scale: 2, nullable: true })
  resolvedDiscountAmount!: number | null;

  @Column({ name: "invoice_charges_confirmed_at", type: "datetime", nullable: true })
  invoiceChargesConfirmedAt!: Date | null;

  @Column({ name: "invoice_charges_confirmed_by_user_id", type: "int", nullable: true })
  invoiceChargesConfirmedByUserId!: number | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
