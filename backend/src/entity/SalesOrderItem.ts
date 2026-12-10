import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from "typeorm";
import { SalesOrder } from "./SalesOrder";
import { Vendor } from "./Vendor";

// relationships to attachments/jobs are handled from their side to keep this model minimal

@Entity("sales_order_items")
export class SalesOrderItem {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => SalesOrder, (order) => order.items, { onDelete: "CASCADE" })
  @JoinColumn({ name: "sales_order_id" })
  salesOrder!: SalesOrder;

  @Column({ name: "item_title" })
  itemTitle!: string;

  @Column({ name: "item_subtitle", nullable: true })
  itemSubtitle!: string;

  @Column({ name: "notes", type: "text", nullable: true })
  notes!: string | null;

  /** Per-line files shown in Documents & Files when this row is selected. */
  @Column({ name: "documents", type: "json", nullable: true })
  documents!: { name: string; path: string }[] | null;

  @Column({ name: "price_tiers", type: "json", nullable: true })
  price_tiers!: { minQty: number; unitPrice: number }[] | null;

  @Column({ name: "temp_bom", type: "json", nullable: true })
  temp_bom!: any | null;

  @Column({ type: "decimal", precision: 10, scale: 2 })
  price!: number;

  @Column({ type: "int", default: 1 })
  quantity!: number;

  @Column({ type: "decimal", precision: 10, scale: 2 })
  total!: number;

  @Column({ name: "markup_pct", type: "decimal", precision: 10, scale: 2, nullable: true })
  markup_pct!: number | null;

  // ===============================
  // Deliverable Timeline (NEW)
  // ===============================

  @Column({ type: "date", nullable: true })
  ordered_date!: string | null;

  @Column({ type: "date", nullable: true })
  production_due_date!: string | null;

  @Column({ type: "date", nullable: true })
  ship_by_date!: string | null;

  @Column({ type: "date", nullable: true })
  delivery_due_date!: string | null;

  @Column({ type: "date", nullable: true })
  estimated_low_priority_date!: string | null;

  @Column({ type: "date", nullable: true })
  estimated_moderate_priority_date!: string | null;

  // ===============================
  // Master Item Catalog Link
  // ===============================

  @Column({ name: "item_id", type: "int", nullable: true })
  itemId!: number | null;

  @Column({ name: "is_subcontracted", type: "boolean", default: false })
  is_subcontracted!: boolean;

  @Column({ name: "vendor_id", type: "int", nullable: true })
  vendor_id!: number | null;

  @ManyToOne(() => Vendor, { nullable: true })
  @JoinColumn({ name: "vendor_id" })
  vendor!: Vendor | null;

  /** Stable link to quotation line when SO was created from a quotation (avoids ambiguous multi-line matching). */
  @Column({ name: "quotation_item_id", type: "int", nullable: true })
  quotation_item_id!: number | null;

  @Column({ name: "free_issue", type: "boolean", default: false })
  free_issue!: boolean;

  @Column({ name: "free_issue_eta", type: "date", nullable: true })
  free_issue_eta!: string | null;

  @Column({ name: "received_qty", type: "int", default: 0 })
  received_qty!: number;

  @Column({ name: "grn_number", type: "varchar", length: 150, nullable: true })
  grn_number!: string | null;

  @Column({ name: "fulfillment_mode", type: "varchar", length: 50, nullable: true })
  fulfillment_mode!: string | null;

  @Column({ name: "reserve_qty", type: "int", default: 0 })
  reserve_qty!: number;

  @Column({ name: "free_issue_components", type: "text", nullable: true })
  free_issue_components!: string | null;

  @Column({ name: "subcontract_document", type: "varchar", length: 255, nullable: true })
  subcontract_document!: string | null;

  @Column({ name: "pricing_mode", type: "varchar", length: 20, nullable: true })
  pricing_mode!: string | null;

  @Column({ name: "lead_time", type: "varchar", length: 100, nullable: true })
  lead_time!: string | null;

  /** Primary attachment for this make line (shared across jobs/ops). */
  @Column({ name: "primary_attachment_ref", type: "json", nullable: true })
  primaryAttachmentRef!: {
    source: "item_file" | "so_attachment" | "cad_model";
    id?: number;
    path?: string;
  } | null;

  // Relationships


  // Optional reverse relations removed to avoid circular import/type issues
}
