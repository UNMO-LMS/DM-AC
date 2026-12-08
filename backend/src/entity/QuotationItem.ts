import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  JoinColumn
} from "typeorm";
import { Quotation } from "./Quotation";
import { Vendor } from "./Vendor";


@Entity("quotation_items")
export class QuotationItem {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Quotation, (quotation) => quotation.items, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "quotation_id" })
  quotation!: Quotation;

  @Column({ length: 150 })
  item_title!: string;

  @Column({ length: 255, nullable: true })
  item_subtitle!: string;

  @Column({ type: "int", default: 1 })
  quantity!: number;

  @Column({ type: "decimal", precision: 10, scale: 2 })
  price!: number;

  @Column({ type: "decimal", precision: 10, scale: 2, nullable: true })
  total!: number;

  @Column({ name: "markup_pct", type: "decimal", precision: 10, scale: 2, nullable: true })
  markup_pct!: number | null;

  @Column({ name: "notes", type: "text", nullable: true })
  notes!: string | null;

  /** Per-line files shown in Documents & Files when this row is selected. */
  @Column({ name: "documents", type: "json", nullable: true })
  documents!: { name: string; path: string }[] | null;

  @Column({ name: "price_tiers", type: "json", nullable: true })
  price_tiers!: { minQty: number; unitPrice: number }[] | null;

  @Column({ name: "temp_bom", type: "json", nullable: true })
  temp_bom!: any | null;

  // ===============================
  // Master Item Catalog Link
  // ===============================

  @Column({ name: "item_id", type: "int", nullable: true })
  itemId!: number | null;

  @ManyToOne("Item", { createForeignKeyConstraints: false })
  @JoinColumn({ name: "item_id" })
  item!: any;

  @Column({ name: "is_subcontracted", type: "boolean", default: false })
  is_subcontracted!: boolean;

  @Column({ name: "vendor_id", type: "int", nullable: true })
  vendor_id!: number | null;

  @ManyToOne(() => Vendor, { nullable: true })
  @JoinColumn({ name: "vendor_id" })
  vendor!: Vendor | null;

  @Column({ name: "subcontract_document", type: "varchar", length: 255, nullable: true })
  subcontract_document!: string | null;

  @Column({ name: "lead_time", type: "varchar", length: 100, nullable: true })
  lead_time!: string | null;

  /** How the line was priced: calculator | manual | subcon */
  @Column({ name: "pricing_mode", type: "varchar", length: 20, nullable: true })
  pricing_mode!: string | null;

  @Column({ name: "free_issue", type: "boolean", default: false })
  free_issue!: boolean;

  @Column({ name: "free_issue_eta", type: "date", nullable: true })
  free_issue_eta!: string | null;

  @Column({ name: "free_issue_components", type: "text", nullable: true })
  free_issue_components!: string | null;

  @Column({ name: "isWon", type: "boolean", default: true })
  isWon!: boolean;

  @CreateDateColumn()
  created_at!: Date;
}
