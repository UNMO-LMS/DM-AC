import { api } from "../lib/api";

export type BomToolingOverrides = {
  tool_diameter?: number | string | null;
  tool_length?: number | string | null;
  tool_radius?: number | string | null;
  tool_min_regrind_count?: number | string | null;
};

export type BomRoundBarOverrides = {
  cut_length?: number | string | null;
  kerf_allowance?: number | string | null;
  facing_allowance?: number | string | null;
  bar_outer_diameter?: number | string | null;
  bar_inner_diameter?: number | string | null;
  density_g_cm3?: number | string | null;
  stock_length_mm?: number | string | null;
  price_per_kg?: number | string | null;
  min_reusable_mm?: number | string | null;
  price_basis?: string | null;
  parts_per_billet?: number | string | null;
  base_unit_price?: number | string | null;
  scrap_cost?: number | string | null;
  formula_qty?: number | string | null;
  billet_x_mm?: number | string | null;
  billet_y_mm?: number | string | null;
  billet_z_mm?: number | string | null;
  raw_material_grade_spec?: string | null;
};

export type BomSheetOverrides = {
  part_length?: number | string | null;
  part_width?: number | string | null;
  part_spacing?: number | string | null;
  border_margin?: number | string | null;
  parts_per_sheet_override?: number | string | null;
};

export type BomBlockOverrides = {
  cleanup_allowance?: number | string | null;
  block_mode?: "discrete" | "cut" | null;
};

export type BomHexOverrides = {
  section_profile?: number | string | null;
  section_area_mm2?: number | string | null;
};

export const bomService = {
  getBom: async (itemId: number | string) => {
    const res = await api.get(`/api/bom/item/${itemId}`);
    return res.data?.bom ?? res.data ?? [];
  },

  explodeBom: async (itemId: number | string, quantity: number = 1) => {
    const res = await api.post("/api/bom/explode", { item_id: Number(itemId), quantity });
    const rows = res.data?.componentDemand ?? res.data?.explosion ?? res.data ?? [];
    return Array.isArray(rows) ? rows : [];
  },

  createBom: async (data: {
    parentItemId: number;
    componentItemId: number;
    quantity: number;
    unit_of_measure: string;
    unit_cost?: number;
  } & BomToolingOverrides & BomRoundBarOverrides & BomSheetOverrides & BomBlockOverrides & BomHexOverrides) => {
    const payload: Record<string, unknown> = {
      parent_item_id: data.parentItemId,
      component_item_id: data.componentItemId,
      quantity_per_unit: data.quantity,
      unit_of_measure: data.unit_of_measure,
    };
    if (data.tool_diameter !== undefined) payload.tool_diameter = data.tool_diameter;
    if (data.tool_length !== undefined) payload.tool_length = data.tool_length;
    if (data.tool_radius !== undefined) payload.tool_radius = data.tool_radius;
    if (data.tool_min_regrind_count !== undefined) {
      payload.tool_min_regrind_count = data.tool_min_regrind_count;
    }
    if (data.cut_length !== undefined) payload.cut_length = data.cut_length;
    if (data.kerf_allowance !== undefined) payload.kerf_allowance = data.kerf_allowance;
    if (data.facing_allowance !== undefined) payload.facing_allowance = data.facing_allowance;
    if (data.bar_outer_diameter !== undefined) payload.bar_outer_diameter = data.bar_outer_diameter;
    if (data.bar_inner_diameter !== undefined) payload.bar_inner_diameter = data.bar_inner_diameter;
    if (data.density_g_cm3 !== undefined) payload.density_g_cm3 = data.density_g_cm3;
    if (data.stock_length_mm !== undefined) payload.stock_length_mm = data.stock_length_mm;
    if (data.price_per_kg !== undefined) payload.price_per_kg = data.price_per_kg;
    if (data.min_reusable_mm !== undefined) payload.min_reusable_mm = data.min_reusable_mm;
    if (data.price_basis !== undefined) payload.price_basis = data.price_basis;
    if (data.parts_per_billet !== undefined) payload.parts_per_billet = data.parts_per_billet;
    if (data.base_unit_price !== undefined) payload.base_unit_price = data.base_unit_price;
    if (data.scrap_cost !== undefined) payload.scrap_cost = data.scrap_cost;
    if (data.formula_qty !== undefined) payload.formula_qty = data.formula_qty;
    if (data.billet_x_mm !== undefined) payload.billet_x_mm = data.billet_x_mm;
    if (data.billet_y_mm !== undefined) payload.billet_y_mm = data.billet_y_mm;
    if (data.billet_z_mm !== undefined) payload.billet_z_mm = data.billet_z_mm;
    if (data.raw_material_grade_spec !== undefined) {
      payload.raw_material_grade_spec = data.raw_material_grade_spec;
    }
    if (data.section_profile !== undefined) payload.section_profile = data.section_profile;
    if (data.section_area_mm2 !== undefined) payload.section_area_mm2 = data.section_area_mm2;
    if (data.part_length !== undefined) payload.part_length = data.part_length;
    if (data.part_width !== undefined) payload.part_width = data.part_width;
    if (data.part_spacing !== undefined) payload.part_spacing = data.part_spacing;
    if (data.border_margin !== undefined) payload.border_margin = data.border_margin;
    if (data.parts_per_sheet_override !== undefined) {
      payload.parts_per_sheet_override = data.parts_per_sheet_override;
    }
    if (data.cleanup_allowance !== undefined) payload.cleanup_allowance = data.cleanup_allowance;
    if (data.block_mode !== undefined) payload.block_mode = data.block_mode;
    const res = await api.post("/api/bom", payload);
    return res.data?.bomEntry ?? res.data;
  },

  updateBom: async (
    id: number | string,
    data: Partial<{
      quantity: number;
      unit_of_measure: string;
      unit_cost: number;
      unit_price: number | null;
      notes: string;
    }> &
      BomToolingOverrides &
      BomRoundBarOverrides &
      BomSheetOverrides &
      BomBlockOverrides &
      BomHexOverrides
  ) => {
    const payload: Record<string, unknown> = {};
    if (data.quantity !== undefined) payload.quantity_per_unit = data.quantity;
    if (data.unit_of_measure !== undefined) payload.unit_of_measure = data.unit_of_measure;
    if (data.notes !== undefined) payload.notes = data.notes;
    if (data.unit_price !== undefined) payload.unit_price = data.unit_price;
    if (data.unit_cost !== undefined) payload.unit_price = data.unit_cost;
    if (data.tool_diameter !== undefined) payload.tool_diameter = data.tool_diameter;
    if (data.tool_length !== undefined) payload.tool_length = data.tool_length;
    if (data.tool_radius !== undefined) payload.tool_radius = data.tool_radius;
    if (data.tool_min_regrind_count !== undefined) {
      payload.tool_min_regrind_count = data.tool_min_regrind_count;
    }
    if (data.cut_length !== undefined) payload.cut_length = data.cut_length;
    if (data.kerf_allowance !== undefined) payload.kerf_allowance = data.kerf_allowance;
    if (data.facing_allowance !== undefined) payload.facing_allowance = data.facing_allowance;
    if (data.bar_outer_diameter !== undefined) payload.bar_outer_diameter = data.bar_outer_diameter;
    if (data.bar_inner_diameter !== undefined) payload.bar_inner_diameter = data.bar_inner_diameter;
    if (data.density_g_cm3 !== undefined) payload.density_g_cm3 = data.density_g_cm3;
    if (data.stock_length_mm !== undefined) payload.stock_length_mm = data.stock_length_mm;
    if (data.price_per_kg !== undefined) payload.price_per_kg = data.price_per_kg;
    if (data.min_reusable_mm !== undefined) payload.min_reusable_mm = data.min_reusable_mm;
    if (data.price_basis !== undefined) payload.price_basis = data.price_basis;
    if (data.parts_per_billet !== undefined) payload.parts_per_billet = data.parts_per_billet;
    if (data.base_unit_price !== undefined) payload.base_unit_price = data.base_unit_price;
    if (data.scrap_cost !== undefined) payload.scrap_cost = data.scrap_cost;
    if (data.formula_qty !== undefined) payload.formula_qty = data.formula_qty;
    if (data.billet_x_mm !== undefined) payload.billet_x_mm = data.billet_x_mm;
    if (data.billet_y_mm !== undefined) payload.billet_y_mm = data.billet_y_mm;
    if (data.billet_z_mm !== undefined) payload.billet_z_mm = data.billet_z_mm;
    if (data.raw_material_grade_spec !== undefined) {
      payload.raw_material_grade_spec = data.raw_material_grade_spec;
    }
    if (data.section_profile !== undefined) payload.section_profile = data.section_profile;
    if (data.section_area_mm2 !== undefined) payload.section_area_mm2 = data.section_area_mm2;
    if (data.part_length !== undefined) payload.part_length = data.part_length;
    if (data.part_width !== undefined) payload.part_width = data.part_width;
    if (data.part_spacing !== undefined) payload.part_spacing = data.part_spacing;
    if (data.border_margin !== undefined) payload.border_margin = data.border_margin;
    if (data.parts_per_sheet_override !== undefined) {
      payload.parts_per_sheet_override = data.parts_per_sheet_override;
    }
    if (data.cleanup_allowance !== undefined) payload.cleanup_allowance = data.cleanup_allowance;
    if (data.block_mode !== undefined) payload.block_mode = data.block_mode;

    const res = await api.put(`/api/bom/${id}`, payload);
    return res.data?.bomEntry ?? res.data?.bom ?? res.data;
  },

  deleteBom: async (id: number | string) => {
    const res = await api.delete(`/api/bom/${id}`);
    return res.data;
  },

  postWholeBomSuggestion: async (itemId: number, assemblyQty: number) => {
    const res = await api.post("/api/bom/suggestion", { itemId, assemblyQty });
    return res.data as WholeBomSuggestionApiResponse;
  },
};

export type WholeBomLineCoverageRow = {
  lineKey: string;
  bomId: number;
  label: string;
  status: string;
  hint: string;
  rollUpSource?: string;
};

export type WholeBomSuggestionSnapshot = {
  assemblyQty: number;
  totalCost: number;
  analysedTotal: number;
  catalogPricedTotal: number;
  unitCost: number;
  barsAndSheetsToBuy: number;
  totalCostedScrap: number;
  totalPhysicalLeftover: number;
  totalCashOutlay: number;
  lineEvals: Array<{
    lineKey: string;
    bomId?: number;
    componentItemId?: number;
    label: string;
    role: string;
    materialForm?: string;
    pieces: number;
    piecesPerAssembly?: number;
    stockUnits: number;
    stockUnitLabel: string;
    physicalLeftover: number;
    physicalLeftoverUnit: string;
    costedScrap: number;
    cashOutlay: number;
    consumableSurplus: number;
    lineCost: number;
    unitCost?: number;
    includedInTotals: boolean;
    blocked?: boolean;
    blockReason?: string | null;
  }>;
};

export type WholeBomSuggestionApiResponse = {
  ok: boolean;
  itemId: number;
  requestedAssemblyQty: number;
  stockIgnoredNote: string;
  formsWithScrapModel: string[];
  formsWithoutScrapModel: string[];
  lineCoverage: WholeBomLineCoverageRow[];
  costSplit: { analysedTotal: number; catalogPricedTotal: number };
  requested: WholeBomSuggestionSnapshot;
  breakpoints: Array<
    Pick<
      WholeBomSuggestionSnapshot,
      | "assemblyQty"
      | "totalCost"
      | "analysedTotal"
      | "catalogPricedTotal"
      | "unitCost"
      | "barsAndSheetsToBuy"
      | "totalCostedScrap"
      | "totalPhysicalLeftover"
      | "totalCashOutlay"
    >
  >;
  recommendations: {
    recommendedAssemblyQty: number | null;
    headline: string;
    supportingLines: string[];
  };
  scrapRanking: Array<{
    lineKey: string;
    label: string;
    materialForm: string;
    costedScrap: number;
    assemblyQty: number;
    pieces: number;
  }>;
};
