import { api } from "../lib/api";

export type GroupLockedSnapshot = {
  material_form: string;
  material_grade: string;
  outer_diameter?: number | null;
  inner_diameter?: number | null;
  section_profile?: number | null;
  thickness?: string | null;
  width?: string | null;
  length?: string | null;
  height?: string | null;
  tool_id?: string | null;
  tooling_subtype?: string | null;
  tooling_regrindable?: boolean | null;
};

export type MaterialGroupCheck = {
  exists: boolean;
  parentId: number | null;
  groupKey: string;
  displayName: string;
  locked: GroupLockedSnapshot | null;
  defaults: {
    perUnitPrice: number;
    vendorId: number | null;
    vendorName: string | null;
    unit_of_measure: string | null;
    minimum_stock_level: number;
    description?: string | null;
    revision?: string | null;
  } | null;
  sizes: Array<{ id: number; itemId: string; sizeLabel: string | null; sizeKey: string | null }>;
};

export type ItemGroupContext = {
  isGroupParent: boolean;
  parent: { id: number; itemId: string; itemName: string; groupKey: string } | null;
  sizes: Array<{ id: number; itemId: string; itemName: string; sizeLabel: string | null; sizeKey: string | null }>;
};

function toQuery(params: Record<string, string | number | undefined | null>): string {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v != null && String(v).trim() !== "") q.set(k, String(v));
  });
  return q.toString();
}

export const inventoryV2GroupService = {
  checkGroup: async (params: Record<string, string | number | undefined | null>): Promise<MaterialGroupCheck> => {
    const res = await api.get(`/api/items/v2/groups/check-group?${toQuery(params)}`);
    return res.data as MaterialGroupCheck;
  },

  checkSize: async (params: Record<string, string | number | undefined | null>): Promise<{ exists: boolean; itemId: number | null }> => {
    const res = await api.get(`/api/items/v2/groups/check-size?${toQuery(params)}`);
    return res.data;
  },

  createGroupWithSize: async (body: Record<string, unknown>) => {
    const res = await api.post("/api/items/v2/groups", body);
    return res.data;
  },

  addSize: async (parentId: number, body: Record<string, unknown>) => {
    const res = await api.post(`/api/items/v2/groups/${parentId}/sizes`, body);
    return res.data;
  },

  updateSizeDimensions: async (sizeId: number, body: Record<string, unknown>) => {
    const res = await api.patch(`/api/items/v2/groups/sizes/${sizeId}/dimensions`, body);
    return res.data;
  },

  getGroupContext: async (itemId: number): Promise<ItemGroupContext> => {
    const res = await api.get(`/api/items/v2/groups/context/${itemId}`);
    return res.data;
  },

  searchMaterialGrades: async (materialForm: string, q?: string): Promise<string[]> => {
    const res = await api.get(
      `/api/items/v2/groups/grades?${toQuery({ material_form: materialForm, q })}`
    );
    return res.data?.grades ?? [];
  },

  searchToolingGroupParents: async (
    q?: string
  ): Promise<
    Array<{
      parentId: number;
      displayName: string;
      tool_id: string;
      tooling_subtype: string;
      tooling_regrindable: boolean;
      sizeCount: number;
      itemImage: string | null;
    }>
  > => {
    const res = await api.get(`/api/items/v2/groups/tooling/parents/search?${toQuery({ q })}`);
    return res.data?.parents ?? [];
  },

  searchStandaloneCatalogItems: async (
    inventoryCategory: string,
    q?: string
  ): Promise<
    Array<{
      id: number;
      itemId: string;
      itemName: string;
      itemSubtitle: string | null;
      onHand: number;
      available: number;
      itemImage: string | null;
    }>
  > => {
    const res = await api.get(
      `/api/items/v2/groups/standalone/search?${toQuery({ inventory_category: inventoryCategory, q })}`
    );
    return res.data?.items ?? [];
  },

  searchMaterialGroupParents: async (
    materialForm: string,
    q?: string
  ): Promise<
    Array<{
      parentId: number;
      displayName: string;
      material_form: string;
      material_grade: string;
      outer_diameter: number | null;
      inner_diameter: number | null;
      section_profile: number | null;
      thickness: string | null;
      sizeCount: number;
      itemImage: string | null;
    }>
  > => {
    const res = await api.get(
      `/api/items/v2/groups/parents/search?${toQuery({ material_form: materialForm, q })}`
    );
    return res.data?.parents ?? [];
  },

  listRawMaterialParentsByGrade: async (
    materialGrade: string
  ): Promise<
    Array<{
      parentId: number;
      material_form: string;
      itemId: string;
      itemName: string;
      outer_diameter: number | null;
      inner_diameter: number | null;
      section_profile: number | null;
      thickness: string | null;
      itemImage: string | null;
    }>
  > => {
    const res = await api.get(
      `/api/items/v2/groups/parents/by-grade?${toQuery({ material_grade: materialGrade })}`
    );
    return res.data?.parents ?? [];
  },

  listMaterialGroupParents: async (
    materialForm: string,
    materialGrade: string
  ): Promise<
    Array<{
      parentId: number;
      displayName: string;
      material_form: string;
      material_grade: string;
      outer_diameter: number | null;
      inner_diameter: number | null;
      section_profile: number | null;
      thickness: string | null;
    }>
  > => {
    const res = await api.get(
      `/api/items/v2/groups/parents?${toQuery({ material_form: materialForm, material_grade: materialGrade })}`
    );
    return res.data?.parents ?? [];
  },

  listGroupSizes: async (
    parentId: number
  ): Promise<
    Array<{
      id: number;
      itemId: string;
      itemName: string;
      sizeLabel: string | null;
      sizeKey: string | null;
      status?: string;
    }>
  > => {
    const res = await api.get(`/api/items/v2/groups/${parentId}/sizes`);
    return res.data?.sizes ?? [];
  },

  deleteSize: async (sizeId: number) => {
    const res = await api.delete(`/api/items/v2/groups/sizes/${sizeId}`);
    return res.data;
  },

  deleteGroup: async (parentId: number) => {
    const res = await api.delete(`/api/items/v2/groups/${parentId}`);
    return res.data;
  },

  listGroupSizesWithInventory: async (
    parentId: number
  ): Promise<
    Array<{
      id: number;
      itemId: string;
      sizeLabel: string | null;
      onHand: number;
      available: number;
    }>
  > => {
    const res = await api.get(`/api/items/v2/groups/${parentId}/sizes?includeInventory=1`);
    return res.data?.sizes ?? [];
  },
};
