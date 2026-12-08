import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { Item } from "./Item";

@Entity("bom")
export class BOM {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "parent_item_id", type: "int" })
  parentItemId!: number; // The Make item

  @ManyToOne(() => Item, { onDelete: "CASCADE" })
  @JoinColumn({ name: "parent_item_id" })
  parentItem!: Item;

  @Column({ name: "component_item_id", type: "int" })
  componentItemId!: number; // The Buy item (component)

  @ManyToOne(() => Item, { onDelete: "CASCADE" })
  @JoinColumn({ name: "component_item_id" })
  componentItem!: Item;

  @Column({ name: "quantity_per_unit", type: "decimal", precision: 10, scale: 4 })
  quantityPerUnit!: number; // How many components needed per 1 parent item

  @Column({ name: "unit_of_measure", type: "varchar", length: 50, nullable: true })
  unitOfMeasure!: string | null;

  @Column({ name: "notes", type: "text", nullable: true })
  notes!: string | null;

  // Raw material override fields (optional, per component)
  @Column({ name: "raw_shelf_life_days", type: "int", nullable: true })
  rawShelfLifeDays!: number | null;

  @Column({ name: "raw_hazardous_flag", type: "boolean", nullable: true })
  rawHazardousFlag!: boolean | null;

  @Column({ name: "raw_storage_temperature", type: "varchar", length: 50, nullable: true })
  rawStorageTemperature!: string | null;

  @Column({ name: "raw_material_grade_spec", type: "varchar", length: 255, nullable: true })
  rawMaterialGradeSpec!: string | null;

  @Column({ name: "raw_material_notes", type: "text", nullable: true })
  rawMaterialNotes!: string | null;

  /** For Tool/Other items: whether to include cost in BOM calculation. Material always included. */
  @Column({ name: "include_cost_in_bom", type: "boolean", default: true })
  includeCostInBom!: boolean;

  /** User override for unit price. When null, uses item/vendor price. Formula stores 4 dp. */
  @Column({ name: "unit_price", type: "decimal", precision: 14, scale: 4, nullable: true })
  unitPrice!: number | null;

  /**
   * Tooling measurement overrides for this BOM line only.
   * Null = fall back to component Item tooling_* values.
   */
  @Column({ name: "tool_diameter", type: "decimal", precision: 12, scale: 4, nullable: true })
  toolDiameter!: number | null;

  @Column({ name: "tool_length", type: "decimal", precision: 12, scale: 4, nullable: true })
  toolLength!: number | null;

  @Column({ name: "tool_radius", type: "decimal", precision: 12, scale: 4, nullable: true })
  toolRadius!: number | null;

  @Column({ name: "tool_min_regrind_count", type: "int", nullable: true })
  toolMinRegrindCount!: number | null;

  /**
   * Round Bar cutting measurements and allowances for this BOM line.
   */
  @Column({ name: "cut_length", type: "decimal", precision: 12, scale: 4, nullable: true })
  cutLength!: number | null;

  @Column({ name: "kerf_allowance", type: "decimal", precision: 12, scale: 4, nullable: true })
  kerfAllowance!: number | null;

  @Column({ name: "facing_allowance", type: "decimal", precision: 12, scale: 4, nullable: true })
  facingAllowance!: number | null;

  @Column({ name: "bar_outer_diameter", type: "decimal", precision: 12, scale: 4, nullable: true })
  barOuterDiameter!: number | null;

  @Column({ name: "bar_inner_diameter", type: "decimal", precision: 12, scale: 4, nullable: true })
  barInnerDiameter!: number | null;

  @Column({ name: "calculated_gross_length", type: "decimal", precision: 12, scale: 4, nullable: true })
  calculatedGrossLength!: number | null;

  @Column({ name: "calculated_weight_kg", type: "decimal", precision: 12, scale: 4, nullable: true })
  calculatedWeightKg!: number | null;

  /** Round Bar formula density override (g/cm³). Null = not set via Formula panel. */
  @Column({ name: "density_g_cm3", type: "decimal", precision: 12, scale: 4, nullable: true })
  densityGCm3!: number | null;

  /** Round Bar line-level stock length override (mm). */
  @Column({ name: "stock_length_mm", type: "decimal", precision: 12, scale: 4, nullable: true })
  stockLengthMm!: number | null;

  /** Round Bar formula vendor £/kg (line-level only; not written back to inventory). */
  @Column({ name: "price_per_kg", type: "decimal", precision: 14, scale: 4, nullable: true })
  pricePerKg!: number | null;

  /** Min reusable leftover length (mm) for bar scrap rule. Default 300. */
  @Column({ name: "min_reusable_mm", type: "decimal", precision: 12, scale: 4, nullable: true })
  minReusableMm!: number | null;

  /** Formula price basis: per_kg | per_billet. */
  @Column({ name: "price_basis", type: "varchar", length: 20, nullable: true })
  priceBasis!: string | null;

  /** Billet parts-per-billet (manual override or computed). */
  @Column({ name: "parts_per_billet", type: "int", nullable: true })
  partsPerBillet!: number | null;

  /** Material-only unit price before scrap share (£/piece). */
  @Column({ name: "base_unit_price", type: "decimal", precision: 14, scale: 4, nullable: true })
  baseUnitPrice!: number | null;

  /** Job scrap cost from bar leftovers (£). */
  @Column({ name: "scrap_cost", type: "decimal", precision: 14, scale: 4, nullable: true })
  scrapCost!: number | null;

  /** Qty the formula unit price was last calculated for. */
  @Column({ name: "formula_qty", type: "int", nullable: true })
  formulaQty!: number | null;

  /** Billet / block line-level dimensions (mm). */
  @Column({ name: "billet_x_mm", type: "decimal", precision: 12, scale: 4, nullable: true })
  billetXMm!: number | null;

  @Column({ name: "billet_y_mm", type: "decimal", precision: 12, scale: 4, nullable: true })
  billetYMm!: number | null;

  @Column({ name: "billet_z_mm", type: "decimal", precision: 12, scale: 4, nullable: true })
  billetZMm!: number | null;

  /**
   * Sheet / Plate cutting measurements and allowances for this BOM line.
   */
  @Column({ name: "part_length", type: "decimal", precision: 12, scale: 4, nullable: true })
  partLength!: number | null;

  @Column({ name: "part_width", type: "decimal", precision: 12, scale: 4, nullable: true })
  partWidth!: number | null;

  @Column({ name: "part_spacing", type: "decimal", precision: 12, scale: 4, nullable: true })
  partSpacing!: number | null;

  @Column({ name: "border_margin", type: "decimal", precision: 12, scale: 4, nullable: true })
  borderMargin!: number | null;

  @Column({ name: "calculated_gross_area", type: "decimal", precision: 14, scale: 4, nullable: true })
  calculatedGrossArea!: number | null;

  @Column({ name: "calculated_nesting_yield", type: "int", nullable: true })
  calculatedNestingYield!: number | null;

  /** Sheet formula: manual parts-per-sheet; null = area-based P. */
  @Column({ name: "parts_per_sheet_override", type: "int", nullable: true })
  partsPerSheetOverride!: number | null;

  /**
   * Billet / Block / Flat cutting/machining measurements and allowances.
   */
  @Column({ name: "cleanup_allowance", type: "decimal", precision: 6, scale: 2, nullable: true })
  cleanupAllowance!: number | null;

  @Column({ name: "block_mode", type: "varchar", length: 20, nullable: true, default: "discrete" })
  blockMode!: string | null;

  @Column({ name: "calculated_gross_width", type: "decimal", precision: 12, scale: 4, nullable: true })
  calculatedGrossWidth!: number | null;

  @Column({ name: "calculated_gross_height", type: "decimal", precision: 12, scale: 4, nullable: true })
  calculatedGrossHeight!: number | null;

  /**
   * Hex / Profile Bar across-flats measurement for this BOM line.
   */
  @Column({ name: "section_profile", type: "decimal", precision: 12, scale: 4, nullable: true })
  sectionProfile!: number | null;

  /** Hex: manual cross-section when A/F is not numeric (e.g. structural profile). */
  @Column({ name: "section_area_mm2", type: "decimal", precision: 14, scale: 4, nullable: true })
  sectionAreaMm2!: number | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;
}

