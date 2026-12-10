export type ItemStatus = "Active" | "Draft" | "Archived" | string;
export type ItemType =
  | "Make Sell"
  | "Make Only"
  | "Buy Sell"
  | "Buy Only"
  | "Buy Lot Tracked"
  | string;

/** Inventory classification categories (nullable on legacy records). */
export const INVENTORY_CATEGORIES = [
  "Assemblies Component",
  "Tooling",
  "Consumables & Hardware",
  "Raw Material",
] as const;
export type InventoryCategory = (typeof INVENTORY_CATEGORIES)[number];

/** Dual-listed: Inventory + Items; quotable; BOM/routing eligible. */
export const ASSEMBLIES_COMPONENT_CATEGORY: InventoryCategory = "Assemblies Component";
export const CONSUMABLES_HARDWARE_CATEGORY: InventoryCategory = "Consumables & Hardware";
export const TOOLING_CATEGORY: InventoryCategory = "Tooling";
export const RAW_MATERIAL_CATEGORY: InventoryCategory = "Raw Material";

export const RAW_MATERIAL_FORMS = [
  "Round Bar",
  "Hollow Bar",
  "Sheet",
  "Block",
  "Hex",
] as const;
export type RawMaterialForm = (typeof RAW_MATERIAL_FORMS)[number];

export const CONSUMABLES_HARDWARE_GROUPS = [
  "Fastener",
  "Fluid/Chemical",
  "Packaging",
  "General",
  "Other",
] as const;
export type ConsumablesHardwareGroup = (typeof CONSUMABLES_HARDWARE_GROUPS)[number];

/** Preset tooling sub-types; "Other" opens a free-text field. */
export const TOOLING_SUBTYPES = [
  "Turning",
  "Milling",
  "Threading",
  "Boring",
  "Other",
] as const;
export type ToolingSubtype = (typeof TOOLING_SUBTYPES)[number];

export const CONSUMABLES_HARDWARE_UOMS = ["Each", "Litre", "Pack"] as const;
export const DEFAULT_INVENTORY_UOMS = ["Pieces", "Kg", "Meter", "Liter"] as const;

export interface ItemInventorySnapshot {
  quantityOnHand?: number;
  quantityAvailable?: number;
  quantityReserved?: number;
  quantityIncoming?: number;
  quantityDemand?: number;
  inventoryCode?: string;
  id?: number;
  totalPieces?: number;
  warehousePieces?: number;
  freeIssuePieces?: number;
  freeIssueAvailable?: number;
  freeIssueAllocated?: number;
}

export interface CatalogItem {
  id: number;
  itemId?: string;
  itemName?: string;
  itemTitle?: string;
  itemSubtitle?: string;
  itemImage?: string | null;
  item_type?: ItemType | null;
  /** Null/undefined = legacy inventory (pre-category behavior). */
  inventory_category?: InventoryCategory | string | null;
  /** Consumables & Hardware sub-group. */
  inventory_group?: ConsumablesHardwareGroup | string | null;
  /** Material Form for Raw Material (Round Bar, Hollow Bar, Sheet, Block, Hex). */
  material_form?: RawMaterialForm | string | null;
  /** Raw Material physical specifications (Round Bar, Hollow Bar, etc.) */
  outer_diameter?: number | string | null;
  inner_diameter?: number | string | null;
  stock_length?: number | string | null;
  section_profile?: number | string | null;
  material_grade?: string | null;
  material_density?: number | string | null;
  tool_id?: string | null;
  tooling_subtype?: string | null;
  tooling_diameter?: number | null;
  tooling_length?: number | null;
  tooling_radius?: number | null;
  tooling_regrindable?: boolean;
  tooling_min_regrind_count?: number | null;
  /** Consumables & Hardware: Reorder Yes → tool breakage + reusable return. */
  consumables_reorderable?: boolean;
  revision?: string | null;
  status?: ItemStatus;
  location?: string | null;
  unit_of_measure?: string;
  perUnitPrice?: number;
  default_unit_price?: number | null;
  description?: string | null;
  vendorId?: number | null;
  vendorName?: string | null;
  speciality?: string | null;
  vendor?: { id?: number; vendorName?: string; speciality?: string };
  inventory?: ItemInventorySnapshot;
  tags?: string[];
  cadModelCount?: number;
  cadThumbnailUrl?: string | null;
  primaryVendorId?: number | null;
  primaryVendorName?: string | null;
  minimum_stock_level?: number;
  maximum_stock_level?: number;
  lead_time_days?: number;
  parent_item_id?: number | null;
  parentItemId?: number | null;
  is_group?: boolean;
  isGroup?: boolean;
  /** True when row was created via Items v2 catalog. */
  items_v2_listed?: boolean;
  /** True when row is listed on Inventory v2 catalog. */
  inventory_v2_listed?: boolean;
  /** API camelCase (normalized to snake_case in itemService). */
  itemsV2Listed?: boolean | number;
  inventoryV2Listed?: boolean | number;
  /** Inventory v2 raw material: grade-level list row spanning multiple material forms. */
  v2GradeHub?: {
    materialGrade: string;
    parentIds: number[];
    materialForms: string[];
    parentsByForm: Record<string, number>;
    gradeCoverImage?: string | null;
  };
  v2SizeCount?: number;
  size_label?: string | null;
  sizeLabel?: string | null;
  group_key?: string | null;
  size_key?: string | null;
  lot_tracked?: boolean;
  attachments?: (string | { name?: string; path?: string })[] | null;
  material?: string;
  material_grade_spec?: string | null;
  grade?: string;
  shape?: string;
  thickness?: string;
  height?: string;
  length?: string;
  width?: string;
  minStockOnHand?: number;
  internalNotes?: string | null;
  temp_bom?: import("./quotation.types").TempBomComponent[] | null;
  routing_notes?: string | null;
  bom_notes?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ItemsSummary {
  make: { count: number; value: number };
  buy: { count: number; value: number };
  sell: { count: number; value: number };
  draft: { count: number };
  archived: { count: number };
}

export interface ItemVendorLink {
  id: number;
  vendorId: number;
  unitPrice?: number;
  isPrimary?: boolean;
  vendor?: { id: number; vendorName?: string; speciality?: string };
}

export const ITEM_TYPES_MAKE = ["Make Sell", "Make Only"] as const;
/** Manufactured catalog types shown under Items. */
export const ITEM_TYPES_FINISHED = ["Make Sell", "Make Only"] as const;
/** Raw materials / tools / consumables / buy stock shown under Inventory. */
export const ITEM_TYPES_INVENTORY = ["Buy Sell", "Buy Lot Tracked", "Buy Only"] as const;
/** Any purchasable type (vendor / unit price rules). */
export const ITEM_TYPES_BUY = ["Buy Sell", "Buy Only", "Buy Lot Tracked"] as const;
export const ITEM_TYPES_ALL = [...ITEM_TYPES_MAKE, ...ITEM_TYPES_INVENTORY] as const;

