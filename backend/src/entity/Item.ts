import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from "typeorm";
import { Vendor } from "./Vendor";
import { ItemCadModel } from "./ItemCadModel";

@Entity("items")
export class Item {
  @PrimaryGeneratedColumn()
  id!: number;

  /** Inventory v2: parent group row (no stock). Sizes point here via parent_item_id. */
  @Column({ name: "parent_item_id", type: "int", nullable: true })
  parentItemId!: number | null;

  @ManyToOne(() => Item, (parent) => parent.childSizes, {
    nullable: true,
    onDelete: "RESTRICT",
  })
  @JoinColumn({ name: "parent_item_id" })
  parentItem!: Item | null;

  @OneToMany(() => Item, (child) => child.parentItem)
  childSizes!: Item[];

  @Column({ name: "is_group", type: "boolean", default: false })
  isGroup!: boolean;

  @Column({ name: "size_label", type: "varchar", length: 191, nullable: true })
  sizeLabel!: string | null;

  @Column({ name: "group_key", type: "varchar", length: 191, nullable: true })
  groupKey!: string | null;

  @Column({ name: "size_key", type: "varchar", length: 191, nullable: true })
  sizeKey!: string | null;

  /** True when created via Inventory v2 catalog (non-group buy stock). */
  @Column({ name: "inventory_v2_listed", type: "boolean", default: false })
  inventoryV2Listed!: boolean;

  /** True when created via Items v2 catalog (make / manufactured parts). */
  @Column({ name: "items_v2_listed", type: "boolean", default: false })
  itemsV2Listed!: boolean;

  @Column({ type: "varchar", length: 50, unique: true })
  itemId!: string;

  @Column({ type: "varchar", length: 255 })
  itemName!: string;

  @Column({ type: "text", nullable: true })
  itemImage!: string;

  @Column({ type: "varchar", length: 255, nullable: true })
  itemSubtitle!: string;

  @Column({ type: "decimal", precision: 10, scale: 2 })
  perUnitPrice!: number;

  @Column({ type: "int", nullable: true })
  vendorId!: number;

  @ManyToOne(() => Vendor, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "vendorId" })
  vendor!: Vendor;

  @Column({ type: "varchar", length: 255, nullable: true })
  vendorName!: string;

  @Column({ type: "varchar", length: 255, nullable: true })
  speciality!: string;

  // ===============================
  // Inventory Management Fields
  // ===============================

  @Column({
    type: "enum",
    enum: ["Make Sell", "Buy Sell", "Buy Lot Tracked", "Make Only", "Buy Only"],
    nullable: true
  })
  item_type!: string | null;

  /** Inventory classification. Null = legacy record (pre-category behavior). */
  @Column({ name: "inventory_category", type: "varchar", length: 100, nullable: true })
  inventory_category!: string | null;

  /** Sub-group for Consumables & Hardware (Fastener, Fluid/Chemical, etc.). */
  @Column({ name: "inventory_group", type: "varchar", length: 100, nullable: true })
  inventory_group!: string | null;

  /** Material Form for Raw Material (Round Bar, Hollow Bar, Sheet, Block, Hex). */
  @Column({ name: "material_form", type: "varchar", length: 100, nullable: true })
  material_form!: string | null;

  /** Round Bar / Hollow Bar / Raw Material physical attributes */
  @Column({ name: "outer_diameter", type: "decimal", precision: 12, scale: 4, nullable: true })
  outer_diameter!: number | null;

  @Column({ name: "inner_diameter", type: "decimal", precision: 12, scale: 4, nullable: true })
  inner_diameter!: number | null;

  @Column({ name: "stock_length", type: "decimal", precision: 12, scale: 4, nullable: true })
  stock_length!: number | null;

  @Column({ name: "section_profile", type: "decimal", precision: 12, scale: 4, nullable: true })
  section_profile!: number | null;

  @Column({ name: "material_grade", type: "varchar", length: 100, nullable: true })
  material_grade!: string | null;

  @Column({ name: "material_density", type: "decimal", precision: 10, scale: 4, nullable: true })
  material_density!: number | null;

  /** Tooling: mandatory tool identifier when inventory_category = Tooling. */
  @Column({ name: "tool_id", type: "varchar", length: 100, nullable: true })
  tool_id!: string | null;

  /** Tooling sub-type (free text, e.g. Turning / Milling). */
  @Column({ name: "tooling_subtype", type: "varchar", length: 100, nullable: true })
  tooling_subtype!: string | null;

  @Column({ name: "tooling_diameter", type: "decimal", precision: 12, scale: 4, nullable: true })
  tooling_diameter!: number | null;

  @Column({ name: "tooling_length", type: "decimal", precision: 12, scale: 4, nullable: true })
  tooling_length!: number | null;

  @Column({ name: "tooling_radius", type: "decimal", precision: 12, scale: 4, nullable: true })
  tooling_radius!: number | null;

  @Column({ name: "tooling_regrindable", type: "boolean", default: false })
  tooling_regrindable!: boolean;

  /**
   * Legacy optional field — no longer required for regrindable tooling.
   * Kept nullable for existing rows; UI/API no longer collect it.
   */
  @Column({ name: "tooling_min_regrind_count", type: "int", nullable: true })
  tooling_min_regrind_count!: number | null;

  /**
   * Consumables & Hardware: Reorder = Yes → eligible for tool breakage
   * and reusable return (same shop-floor path as regrindable tooling).
   */
  @Column({ name: "consumables_reorderable", type: "boolean", default: false })
  consumables_reorderable!: boolean;

  @Column({ type: "varchar", length: 50, nullable: true })
  revision!: string | null;

  @Column({ type: "json", nullable: true })
  temp_bom!: any | null;

  @Column({
    type: "enum",
    enum: ["Active", "Draft", "Archived"],
    default: "Active"
  })
  status!: string;

  @Column({ type: "varchar", length: 255, nullable: true })
  location!: string | null;

  @Column({ type: "boolean", default: false })
  lot_tracked!: boolean;

  @Column({ type: "varchar", length: 50, default: "Pieces" })
  unit_of_measure!: string;

  @Column({ type: "decimal", precision: 10, scale: 2, nullable: true })
  default_unit_price!: number | null;

  @Column({ type: "text", nullable: true })
  description!: string | null;

  @Column({ type: "varchar", length: 255, nullable: true })
  material!: string | null;

  @Column({ type: "varchar", length: 255, nullable: true })
  grade!: string | null;

  @Column({ name: "material_grade_spec", type: "varchar", length: 255, nullable: true })
  material_grade_spec!: string | null;

  @Column({ name: "shelf_life_days", type: "int", nullable: true })
  shelf_life_days!: number | null;

  @Column({ name: "hazardous_flag", type: "boolean", default: false })
  hazardous_flag!: boolean;

  @Column({ name: "storage_temperature", type: "varchar", length: 50, nullable: true })
  storage_temperature!: string | null;

  @Column({ name: "material_notes", type: "text", nullable: true })
  material_notes!: string | null;

  @Column({ name: "supplier_notes", type: "text", nullable: true })
  supplier_notes!: string | null;

  @Column({ name: "routing_notes", type: "text", nullable: true })
  routing_notes!: string | null;

  @Column({ name: "bom_notes", type: "text", nullable: true })
  bom_notes!: string | null;

  @Column({ type: "varchar", length: 100, nullable: true })
  shape!: string | null;

  @Column({ type: "varchar", length: 50, nullable: true })
  thickness!: string | null;

  @Column({ type: "varchar", length: 50, nullable: true })
  length!: string | null;

  @Column({ type: "varchar", length: 50, nullable: true })
  width!: string | null;

  @Column({ type: "varchar", length: 50, nullable: true })
  height!: string | null;

  @Column({ name: "req_exp_date", type: "boolean", default: false })
  reqExpDate!: boolean;

  @Column({ type: "simple-json", nullable: true })
  attachments!: string[] | null;

  @Column({ type: "simple-json", nullable: true })
  certifications!: any[] | null;

  @Column({ name: "cad_model", type: "simple-json", nullable: true })
  cadModel!: {
    stepPath: string;
    fileName: string;
    uploadedAt: string;
    uploadedBy?: number;
  } | null;

  @OneToMany(() => ItemCadModel, (cad) => cad.item)
  cadModels!: ItemCadModel[];

  @Column({ type: "int", default: 0 })
  minimum_stock_level!: number;

  @Column({ type: "int", nullable: true })
  maximum_stock_level!: number | null;

  @Column({ type: "int", nullable: true })
  lead_time_days!: number | null;

  @Column({ name: "quickbooks_item_id", type: "varchar", length: 50, nullable: true })
  quickbooksItemId!: string | null;

  @Column({ name: "quickbooks_item_sync_token", type: "varchar", length: 20, nullable: true })
  quickbooksItemSyncToken!: string | null;

  @Column({ name: "xero_item_id", type: "varchar", length: 255, nullable: true })
  xeroItemId!: string | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

