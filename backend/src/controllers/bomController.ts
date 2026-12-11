import { In } from "typeorm";
import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { BOM } from "../entity/BOM";
import { Item } from "../entity/Item";
import { ItemTag } from "../entity/ItemTag";
import { ItemVendor } from "../entity/ItemVendor";
import { isConsumablesHardware, isItemLike, isRawMaterialCategory, isToolingCategory } from "../constants/inventoryCategories";
import {
  effectiveToolingMinRegrind,
  effectiveToolingStockLength,
  resolveToolingStockDemand,
} from "../utils/toolingConsumption";
import {
  calculateRoundBarGrossLength,
  calculateRoundBarWeightKg,
  calculateHollowBarWeightKg,
  calculateSheetGrossPartDimensions,
  calculateSheetWeightKg,
  calculateSheetStockDemand,
  calculateBlockWeightKg,
  calculateBlockGrossDimensions,
  calculateBlockStockDemand,
  DEFAULT_ROUND_BAR_KERF_MM,
  DEFAULT_ROUND_BAR_FACING_MM,
  DEFAULT_SHEET_KERF_MM,
  DEFAULT_SHEET_SPACING_MM,
  DEFAULT_SHEET_BORDER_MARGIN_MM,
  DEFAULT_BLOCK_CLEANUP_ALLOWANCE_MM,
  DEFAULT_BLOCK_KERF_MM,
  DEFAULT_BLOCK_FACING_MM,
  calculateHexWeightKg,
  calculateHexGrossPieceLength,
  calculateHexStockDemand,
  DEFAULT_HEX_KERF_MM,
  DEFAULT_HEX_FACING_MM,
  resolveMaterialDensity,
  resolveRawMaterialStockDemand,
} from "../utils/rawMaterialConsumption";
import { isHexMaterialForm } from "../utils/materialFormulaCost";
import { isInventoryGroupParent } from "../utils/itemGroupCatalog";
import { computeWholeBomSuggestionForItem } from "../services/wholeBomSuggestionService";
import { loadCatalogDisplayNamesByIds } from "../utils/catalogItemDisplayNames";

export const bomController = {
  /**
   * GET BOM for a specific item (parent item)
   * GET /api/bom/item/:itemId
   */
  async getBOMByItem(req: Request, res: Response) {
    try {
      const itemId = Number(req.params.itemId);
      if (Number.isNaN(itemId)) {
        return res.status(400).json({ ok: false, message: "Invalid item id" });
      }

      const bomRepo = AppDataSource.getRepository(BOM);
      const bomEntries = await bomRepo.find({
        where: { parentItemId: itemId },
        relations: ["parentItem", "componentItem", "componentItem.vendor"],
        order: { createdAt: "ASC" },
      });

      const componentIds = bomEntries.map(b => b.componentItemId);
      const itemVendorRepo = AppDataSource.getRepository(ItemVendor);
      const allItemVendors = componentIds.length > 0
        ? await itemVendorRepo.find({
            where: { itemId: In(componentIds) },
            relations: ["vendor"],
          })
        : [];
      const lowestVendorByItem = new Map<number, { unitPrice: number; vendorName: string }>();
      allItemVendors.forEach(iv => {
        const price = Number(iv.unitPrice);
        const existing = lowestVendorByItem.get(iv.itemId);
        if (!existing || price < existing.unitPrice) {
          lowestVendorByItem.set(iv.itemId, { unitPrice: price, vendorName: iv.vendor?.vendorName || "Vendor" });
        }
      });

      const tagRepo = AppDataSource.getRepository(ItemTag);
      const allTags = componentIds.length > 0
        ? await tagRepo.find({ where: { itemId: In(componentIds) } })
        : [];
      const tagsByItem = new Map<number, string[]>();
      allTags.forEach(t => {
        const arr = tagsByItem.get(t.itemId) || [];
        arr.push(t.tagName);
        tagsByItem.set(t.itemId, arr);
      });

      const parentIds = [
        ...new Set(
          bomEntries
            .map((b) => b.componentItem?.parentItemId)
            .filter((id): id is number => id != null && id > 0)
        ),
      ];
      const itemRepo = AppDataSource.getRepository(Item);
      const parentRows =
        parentIds.length > 0
          ? await itemRepo.find({
              where: { id: In(parentIds) },
              select: ["id", "itemImage", "attachments"],
            })
          : [];
      const parentById = new Map(parentRows.map((p) => [p.id, p]));

      const catalogDisplayNames = await loadCatalogDisplayNamesByIds(itemRepo, componentIds);

      res.json({
        ok: true,
        bom: bomEntries.map(bom => {
          const comp = bom.componentItem;
          const displayName =
            catalogDisplayNames.get(comp.id) || comp.itemName || "Unknown";
          const groupParent = comp.parentItemId ? parentById.get(comp.parentItemId) : undefined;
          const hasOwnCoverImage = Boolean(String(comp.itemImage || "").trim());
          const displayItemImage = hasOwnCoverImage
            ? comp.itemImage
            : groupParent?.itemImage ?? comp.itemImage;
          const childAttachments = Array.isArray(comp.attachments) ? comp.attachments : [];
          const displayAttachments =
            childAttachments.length > 0 ? comp.attachments : groupParent?.attachments ?? comp.attachments;
          const lowestVendor = lowestVendorByItem.get(comp.id);
          const itemFallbackPrice = Number(comp.default_unit_price ?? comp.perUnitPrice ?? 0);
          const vendorPrice = lowestVendor?.unitPrice ?? itemFallbackPrice;
          const vendorNameFromItem = comp.vendor?.vendorName || null;
          const unitPrice = bom.unitPrice != null
            ? Number(bom.unitPrice)
            : vendorPrice;
          const unitPriceSource = bom.unitPrice != null
            ? { isCustom: true, vendorName: null }
            : lowestVendor
              ? { isCustom: false, vendorName: lowestVendor.vendorName }
              : vendorNameFromItem
                ? { isCustom: false, vendorName: vendorNameFromItem }
                : { isCustom: false, vendorName: null };
          const tags = tagsByItem.get(comp.id) || [];
          const isMaterial = tags.includes("Material") || ["Buy Only", "Buy Sell", "Buy Lot Tracked"].includes(String(comp.item_type || ""));
          // Respect "Include cost" checkbox for all components (do not force-include materials)
          const includeCost = bom.includeCostInBom !== false;
          const displayTag = tags.find(t => ["Material", "Tool", "Other"].includes(t))
            || (["Buy Only", "Buy Sell", "Buy Lot Tracked"].includes(String(comp.item_type || "")) ? "Material" : null)
            || tags[0]
            || "—";

          return {
          id: bom.id,
          name: displayName,
          parentItemId: bom.parentItemId,
          parentItem: {
            id: bom.parentItem.id,
            itemId: bom.parentItem.itemId,
            itemName: bom.parentItem.itemName,
          },
          componentItemId: bom.componentItemId,
          componentItem: {
            id: comp.id,
            itemId: comp.itemId,
            itemName: comp.itemName,
            itemSubtitle: comp.itemSubtitle || null,
            itemType: comp.item_type,
            itemImage: displayItemImage,
            attachments: displayAttachments,
            parentItemId: comp.parentItemId,
            itemCategory: null,
            material: comp.material,
            grade: comp.grade,
            shape: comp.shape,
            unit_of_measure: comp.unit_of_measure,
            thickness: comp.thickness,
            width: comp.width,
            length: comp.length,
            height: comp.height,
            section_profile: comp.section_profile != null ? Number(comp.section_profile) : null,
            shelf_life_days: comp.shelf_life_days,
            hazardous_flag: comp.hazardous_flag,
            storage_temperature: comp.storage_temperature,
            material_grade_spec: comp.material_grade_spec,
            material_notes: comp.material_notes,
            supplier_notes: comp.supplier_notes,
            inventory_category: comp.inventory_category,
            material_form: comp.material_form,
            outer_diameter: comp.outer_diameter != null ? Number(comp.outer_diameter) : null,
            inner_diameter: comp.inner_diameter != null ? Number(comp.inner_diameter) : null,
            stock_length: comp.stock_length != null ? Number(comp.stock_length) : null,
            material_grade: comp.material_grade || null,
            sizeLabel: comp.sizeLabel || null,
            material_density: comp.material_density != null ? Number(comp.material_density) : null,
            tool_id: comp.tool_id,
            tooling_subtype: comp.tooling_subtype,
            tooling_diameter: comp.tooling_diameter != null ? Number(comp.tooling_diameter) : null,
            tooling_length: comp.tooling_length != null ? Number(comp.tooling_length) : null,
            tooling_radius: comp.tooling_radius != null ? Number(comp.tooling_radius) : null,
            tooling_regrindable: Boolean(comp.tooling_regrindable),
            tooling_min_regrind_count: comp.tooling_min_regrind_count,
            consumables_reorderable: Boolean(comp.consumables_reorderable),
            unitPrice,
            tags,
            displayTag,
            vendor: comp.vendor ? {
              id: comp.vendor.id,
              vendorCode: comp.vendor.vendorCode,
              vendorName: comp.vendor.vendorName,
              phoneNo: comp.vendor.phoneNo,
              emailAddress: comp.vendor.emailAddress,
              paymentTerms: comp.vendor.paymentTerms,
              shippingMethod: comp.vendor.shippingMethod,
              address: comp.vendor.address,
              lead_time_days: comp.vendor.lead_time_days,
            } : null,
            rawFields: {
              shelf_life_days: comp.shelf_life_days,
              hazardous_flag: comp.hazardous_flag,
              storage_temperature: comp.storage_temperature,
              material_grade_spec: comp.material_grade_spec,
              material_notes: comp.material_notes,
            },
          },
          quantityPerUnit: Number(bom.quantityPerUnit),
          unitOfMeasure: bom.unitOfMeasure,
          notes: bom.notes,
          includeCostInBom: includeCost,
          unitPrice,
          catalogUnitPrice: vendorPrice,
          hasCustomUnitPrice: bom.unitPrice != null,
          unitPriceSource,
          componentCost: includeCost
            ? unitPrice * Number(bom.quantityPerUnit)
            : 0,
          rawOverrides: {
            shelf_life_days: bom.rawShelfLifeDays,
            hazardous_flag: bom.rawHazardousFlag,
            storage_temperature: bom.rawStorageTemperature,
            material_grade_spec: bom.rawMaterialGradeSpec,
            material_notes: bom.rawMaterialNotes,
          },
          // Effective tooling dims: BOM override falls back to inventory master.
          toolDiameter:
            bom.toolDiameter != null
              ? Number(bom.toolDiameter)
              : comp.tooling_diameter != null
                ? Number(comp.tooling_diameter)
                : null,
          toolLength:
            bom.toolLength != null
              ? Number(bom.toolLength)
              : comp.tooling_length != null
                ? Number(comp.tooling_length)
                : null,
          toolRadius:
            bom.toolRadius != null
              ? Number(bom.toolRadius)
              : comp.tooling_radius != null
                ? Number(comp.tooling_radius)
                : null,
          toolMinRegrindCount:
            bom.toolMinRegrindCount != null
              ? Number(bom.toolMinRegrindCount)
              : comp.tooling_min_regrind_count != null
                ? Number(comp.tooling_min_regrind_count)
                : null,
          toolOverrides: {
            diameter: bom.toolDiameter != null ? Number(bom.toolDiameter) : null,
            length: bom.toolLength != null ? Number(bom.toolLength) : null,
            radius: bom.toolRadius != null ? Number(bom.toolRadius) : null,
            min_regrind_count: bom.toolMinRegrindCount,
          },
          isToolingComponent: isToolingCategory(comp.inventory_category),
          isConsumablesComponent: isConsumablesHardware(comp.inventory_category),
          isRawMaterialComponent: isRawMaterialCategory(comp.inventory_category),
          material_form: comp.material_form || null,
          isRoundBar: isRawMaterialCategory(comp.inventory_category) && comp.material_form === "Round Bar",
          isHollowBar: isRawMaterialCategory(comp.inventory_category) && comp.material_form === "Hollow Bar",
          isHex:
            isRawMaterialCategory(comp.inventory_category) && isHexMaterialForm(comp.material_form),
          isSheet: isRawMaterialCategory(comp.inventory_category) && (comp.material_form === "Sheet" || comp.material_form === "Sheet / Plate"),
          isBlock:
            isRawMaterialCategory(comp.inventory_category) &&
            (comp.material_form === "Block" || comp.material_form === "Billet / Block / Flat"),
          // Top-level snake_case for BOM UI (edit/subtitle/allowance)
          cut_length: bom.cutLength != null ? Number(bom.cutLength) : null,
          kerf_allowance: bom.kerfAllowance != null ? Number(bom.kerfAllowance) : null,
          facing_allowance: bom.facingAllowance != null ? Number(bom.facingAllowance) : null,
          bar_outer_diameter: bom.barOuterDiameter != null
            ? Number(bom.barOuterDiameter)
            : comp.outer_diameter != null
              ? Number(comp.outer_diameter)
              : null,
          bar_inner_diameter: bom.barInnerDiameter != null
            ? Number(bom.barInnerDiameter)
            : comp.inner_diameter != null
              ? Number(comp.inner_diameter)
              : null,
          calculated_gross_length: bom.calculatedGrossLength != null ? Number(bom.calculatedGrossLength) : null,
          calculated_gross_width: bom.calculatedGrossWidth != null ? Number(bom.calculatedGrossWidth) : null,
          calculated_weight_kg: bom.calculatedWeightKg != null ? Number(bom.calculatedWeightKg) : null,
          density_g_cm3: bom.densityGCm3 != null ? Number(bom.densityGCm3) : null,
          stock_length_mm:
            bom.stockLengthMm != null
              ? Number(bom.stockLengthMm)
              : comp.stock_length != null
                ? Number(comp.stock_length)
                : null,
          price_per_kg: bom.pricePerKg != null ? Number(bom.pricePerKg) : null,
          min_reusable_mm: bom.minReusableMm != null ? Number(bom.minReusableMm) : null,
          price_basis: bom.priceBasis || null,
          parts_per_billet: bom.partsPerBillet != null ? Number(bom.partsPerBillet) : null,
          base_unit_price: bom.baseUnitPrice != null ? Number(bom.baseUnitPrice) : null,
          scrap_cost: bom.scrapCost != null ? Number(bom.scrapCost) : null,
          formula_qty: bom.formulaQty != null ? Number(bom.formulaQty) : null,
          billet_x_mm:
            bom.billetXMm != null
              ? Number(bom.billetXMm)
              : comp.length != null
                ? Number(comp.length)
                : null,
          billet_y_mm:
            bom.billetYMm != null
              ? Number(bom.billetYMm)
              : comp.width != null
                ? Number(comp.width)
                : null,
          billet_z_mm:
            bom.billetZMm != null
              ? Number(bom.billetZMm)
              : comp.height != null
                ? Number(comp.height)
                : null,
          wall_thickness:
            (comp as any).wall_thickness != null ? Number((comp as any).wall_thickness) : null,
          material_grade:
            bom.rawMaterialGradeSpec ||
            comp.material_grade ||
            null,
          catalogUnitOfMeasure: comp.unit_of_measure || null,
          barInnerDiameter: bom.barInnerDiameter != null
            ? Number(bom.barInnerDiameter)
            : comp.inner_diameter != null
              ? Number(comp.inner_diameter)
              : null,
          partLength: bom.partLength != null ? Number(bom.partLength) : null,
          part_length: bom.partLength != null ? Number(bom.partLength) : null,
          partWidth: bom.partWidth != null ? Number(bom.partWidth) : null,
          part_width: bom.partWidth != null ? Number(bom.partWidth) : null,
          partSpacing: bom.partSpacing != null ? Number(bom.partSpacing) : null,
          part_spacing: bom.partSpacing != null ? Number(bom.partSpacing) : null,
          borderMargin: bom.borderMargin != null ? Number(bom.borderMargin) : null,
          border_margin: bom.borderMargin != null ? Number(bom.borderMargin) : null,
          calculatedGrossArea: bom.calculatedGrossArea != null ? Number(bom.calculatedGrossArea) : null,
          calculated_gross_area: bom.calculatedGrossArea != null ? Number(bom.calculatedGrossArea) : null,
          calculatedNestingYield: bom.calculatedNestingYield != null ? Number(bom.calculatedNestingYield) : null,
          calculated_nesting_yield: bom.calculatedNestingYield != null ? Number(bom.calculatedNestingYield) : null,
          parts_per_sheet_override:
            bom.partsPerSheetOverride != null ? Number(bom.partsPerSheetOverride) : null,
          partsPerSheetOverride:
            bom.partsPerSheetOverride != null ? Number(bom.partsPerSheetOverride) : null,
          calculatedWeightKg: bom.calculatedWeightKg != null ? Number(bom.calculatedWeightKg) : null,
          sheet: {
            partLength: bom.partLength != null ? Number(bom.partLength) : (bom.cutLength != null ? Number(bom.cutLength) : null),
            partWidth: bom.partWidth != null ? Number(bom.partWidth) : null,
            beamKerf: bom.kerfAllowance != null ? Number(bom.kerfAllowance) : DEFAULT_SHEET_KERF_MM,
            partSpacing: bom.partSpacing != null ? Number(bom.partSpacing) : DEFAULT_SHEET_SPACING_MM,
            borderMargin: bom.borderMargin != null ? Number(bom.borderMargin) : DEFAULT_SHEET_BORDER_MARGIN_MM,
            calculatedGrossArea: bom.calculatedGrossArea != null ? Number(bom.calculatedGrossArea) : null,
            calculatedNestingYield: bom.calculatedNestingYield != null ? Number(bom.calculatedNestingYield) : null,
            calculatedWeightKg: bom.calculatedWeightKg != null ? Number(bom.calculatedWeightKg) : null,
            thickness: comp.thickness != null ? Number(comp.thickness) : null,
            sheetWidth: comp.width != null ? Number(comp.width) : null,
            sheetLength: comp.length != null ? Number(comp.length) : null,
            materialGrade: comp.material_grade || null,
            materialDensity: comp.material_density != null ? Number(comp.material_density) : resolveMaterialDensity(comp.material_grade),
          },
          roundBar: {
            cutLength: bom.cutLength != null ? Number(bom.cutLength) : null,
            kerfAllowance: bom.kerfAllowance != null ? Number(bom.kerfAllowance) : DEFAULT_ROUND_BAR_KERF_MM,
            facingAllowance: bom.facingAllowance != null ? Number(bom.facingAllowance) : DEFAULT_ROUND_BAR_FACING_MM,
            barOuterDiameter: bom.barOuterDiameter != null
              ? Number(bom.barOuterDiameter)
              : comp.outer_diameter != null
                ? Number(comp.outer_diameter)
                : null,
            barInnerDiameter: bom.barInnerDiameter != null
              ? Number(bom.barInnerDiameter)
              : comp.inner_diameter != null
                ? Number(comp.inner_diameter)
                : null,
            grossCutLength: bom.calculatedGrossLength != null
              ? Number(bom.calculatedGrossLength)
              : bom.cutLength != null
                ? calculateRoundBarGrossLength(
                    Number(bom.cutLength),
                    bom.kerfAllowance != null ? Number(bom.kerfAllowance) : DEFAULT_ROUND_BAR_KERF_MM,
                    bom.facingAllowance != null ? Number(bom.facingAllowance) : DEFAULT_ROUND_BAR_FACING_MM
                  )
                : null,
            calculatedWeightKg: bom.calculatedWeightKg != null ? Number(bom.calculatedWeightKg) : null,
            stockLength: comp.stock_length != null ? Number(comp.stock_length) : null,
            materialGrade: comp.material_grade || null,
            materialDensity: comp.material_density != null ? Number(comp.material_density) : resolveMaterialDensity(comp.material_grade),
          },
          // Only emit Block fields for Block form — defaults here falsely badge Tooling/Consumables as Block.
          cleanupAllowance:
            isRawMaterialCategory(comp.inventory_category) &&
            (comp.material_form === "Block" || comp.material_form === "Billet / Block / Flat")
              ? bom.cleanupAllowance != null
                ? Number(bom.cleanupAllowance)
                : DEFAULT_BLOCK_CLEANUP_ALLOWANCE_MM
              : bom.cleanupAllowance != null
                ? Number(bom.cleanupAllowance)
                : null,
          cleanup_allowance:
            isRawMaterialCategory(comp.inventory_category) &&
            (comp.material_form === "Block" || comp.material_form === "Billet / Block / Flat")
              ? bom.cleanupAllowance != null
                ? Number(bom.cleanupAllowance)
                : DEFAULT_BLOCK_CLEANUP_ALLOWANCE_MM
              : bom.cleanupAllowance != null
                ? Number(bom.cleanupAllowance)
                : null,
          blockMode:
            isRawMaterialCategory(comp.inventory_category) &&
            (comp.material_form === "Block" || comp.material_form === "Billet / Block / Flat")
              ? bom.blockMode || "discrete"
              : bom.blockMode || null,
          block_mode:
            isRawMaterialCategory(comp.inventory_category) &&
            (comp.material_form === "Block" || comp.material_form === "Billet / Block / Flat")
              ? bom.blockMode || "discrete"
              : bom.blockMode || null,
          calculatedGrossHeight: bom.calculatedGrossHeight != null ? Number(bom.calculatedGrossHeight) : null,
          calculated_gross_height: bom.calculatedGrossHeight != null ? Number(bom.calculatedGrossHeight) : null,
          block: {
            cleanupAllowance: bom.cleanupAllowance != null ? Number(bom.cleanupAllowance) : DEFAULT_BLOCK_CLEANUP_ALLOWANCE_MM,
            blockMode: bom.blockMode || "discrete",
            grossLength: bom.calculatedGrossLength != null ? Number(bom.calculatedGrossLength) : null,
            grossWidth: bom.calculatedGrossWidth != null ? Number(bom.calculatedGrossWidth) : null,
            grossHeight: bom.calculatedGrossHeight != null ? Number(bom.calculatedGrossHeight) : null,
            calculatedWeightKg: bom.calculatedWeightKg != null ? Number(bom.calculatedWeightKg) : null,
            length: comp.length != null ? Number(comp.length) : null,
            width: comp.width != null ? Number(comp.width) : null,
            height: comp.height != null ? Number(comp.height) : null,
            materialGrade: comp.material_grade || null,
            materialDensity: comp.material_density != null ? Number(comp.material_density) : resolveMaterialDensity(comp.material_grade),
          },
          sectionProfile: bom.sectionProfile != null
            ? Number(bom.sectionProfile)
            : comp.section_profile != null
              ? Number(comp.section_profile)
              : null,
          section_profile: bom.sectionProfile != null
            ? Number(bom.sectionProfile)
            : comp.section_profile != null
              ? Number(comp.section_profile)
              : null,
          sectionAreaMm2: bom.sectionAreaMm2 != null ? Number(bom.sectionAreaMm2) : null,
          section_area_mm2: bom.sectionAreaMm2 != null ? Number(bom.sectionAreaMm2) : null,
          hex: {
            cutLength: bom.cutLength != null ? Number(bom.cutLength) : null,
            kerfAllowance: bom.kerfAllowance != null ? Number(bom.kerfAllowance) : DEFAULT_HEX_KERF_MM,
            facingAllowance: bom.facingAllowance != null ? Number(bom.facingAllowance) : DEFAULT_HEX_FACING_MM,
            sectionProfile: bom.sectionProfile != null
              ? Number(bom.sectionProfile)
              : comp.section_profile != null
                ? Number(comp.section_profile)
                : null,
            sectionAreaMm2: bom.sectionAreaMm2 != null ? Number(bom.sectionAreaMm2) : null,
            grossLength: bom.calculatedGrossLength != null ? Number(bom.calculatedGrossLength) : null,
            calculatedWeightKg: bom.calculatedWeightKg != null ? Number(bom.calculatedWeightKg) : null,
            stockLength: comp.stock_length != null ? Number(comp.stock_length) : null,
            materialGrade: comp.material_grade || null,
            materialDensity: comp.material_density != null ? Number(comp.material_density) : resolveMaterialDensity(comp.material_grade),
          },
          createdAt: bom.createdAt,
          updatedAt: bom.updatedAt,
        };
        }),
      });
    } catch (err) {
      console.error("Error fetching BOM:", err);
      res.status(500).json({ ok: false, message: "Error fetching BOM" });
    }
  },

  /**
   * Create BOM entry
   * POST /api/bom
   */
  async createBOM(req: Request, res: Response) {
    try {
      const {
        parent_item_id,
        component_item_id,
        quantity_per_unit,
        unit_of_measure,
        notes,
        raw_shelf_life_days,
        raw_hazardous_flag,
        raw_storage_temperature,
        raw_material_grade_spec,
        raw_material_notes,
        include_cost_in_bom,
        unit_price,
        tool_diameter,
        tool_length,
        tool_radius,
        tool_min_regrind_count,
      } = req.body;

      if (!parent_item_id || !component_item_id || quantity_per_unit === undefined) {
        return res.status(400).json({
          ok: false,
          message: "parent_item_id, component_item_id, and quantity_per_unit are required",
        });
      }

      // Validate parent item is a Make item
      const itemRepo = AppDataSource.getRepository(Item);
      const parentItem = await itemRepo.findOne({ where: { id: parent_item_id } });
      if (!parentItem) {
        return res.status(404).json({ ok: false, message: "Parent item not found" });
      }

      if (!isItemLike(parentItem)) {
        return res.status(400).json({
          ok: false,
          message: "Parent item must be a Make item or Assemblies Component",
        });
      }

      // Validate component item exists
      const componentItem = await itemRepo.findOne({ where: { id: component_item_id } });
      if (!componentItem) {
        return res.status(404).json({ ok: false, message: "Component item not found" });
      }
      if (isInventoryGroupParent(componentItem)) {
        return res.status(400).json({
          ok: false,
          message: "Cannot add a material group parent to BOM. Select a stock size row instead.",
        });
      }

      const tagRepo = AppDataSource.getRepository(ItemTag);
      const componentTags = await tagRepo.find({ where: { itemId: componentItem.id } });
      const isMaterial = componentTags.some((tag) => tag.tagName === "Material")
        || ["Buy Only", "Buy Sell", "Buy Lot Tracked"].includes(String(componentItem.item_type || ""));
      const defaultIncludeCost = isMaterial ? true : (include_cost_in_bom !== false);

      // Check if BOM entry already exists
      const bomRepo = AppDataSource.getRepository(BOM);
      const existing = await bomRepo.findOne({
        where: {
          parentItemId: parent_item_id,
          componentItemId: component_item_id,
        },
      });

      if (existing) {
        return res.status(400).json({
          ok: false,
          message: "This variation already exists in the BOM. Duplicate entries are not allowed.",
        });
      }

      const parseOptDec = (raw: unknown): number | null => {
        if (raw == null || String(raw).trim() === "") return null;
        const n = Number(raw);
        return Number.isFinite(n) ? n : null;
      };
      const isTooling = isToolingCategory(componentItem.inventory_category);
      // Seed BOM tooling overrides from inventory when adding a tooling component,
      // unless the client already sent explicit overrides.
      const seededDiameter =
        tool_diameter !== undefined
          ? parseOptDec(tool_diameter)
          : isTooling && componentItem.tooling_diameter != null
            ? Number(componentItem.tooling_diameter)
            : null;
      const seededLength =
        tool_length !== undefined
          ? parseOptDec(tool_length)
          : isTooling && componentItem.tooling_length != null
            ? Number(componentItem.tooling_length)
            : null;
      const seededRadius =
        tool_radius !== undefined
          ? parseOptDec(tool_radius)
          : isTooling && componentItem.tooling_radius != null
            ? Number(componentItem.tooling_radius)
            : null;
      let seededMinRegrind: number | null = null;
      if (tool_min_regrind_count !== undefined) {
        seededMinRegrind =
          tool_min_regrind_count != null && String(tool_min_regrind_count).trim() !== ""
            ? parseInt(String(tool_min_regrind_count), 10) || null
            : null;
      } else if (isTooling && componentItem.tooling_min_regrind_count != null) {
        seededMinRegrind = Number(componentItem.tooling_min_regrind_count);
      }

      const isRoundBar =
        isRawMaterialCategory(componentItem.inventory_category) &&
        componentItem.material_form === "Round Bar";
      const isHollowBar =
        isRawMaterialCategory(componentItem.inventory_category) &&
        componentItem.material_form === "Hollow Bar";
      const isSheet =
        isRawMaterialCategory(componentItem.inventory_category) &&
        (componentItem.material_form === "Sheet" || componentItem.material_form === "Sheet / Plate");
      const isBlock =
        isRawMaterialCategory(componentItem.inventory_category) &&
        (componentItem.material_form === "Block" ||
          componentItem.material_form === "Billet / Block / Flat");
      const isHex =
        isRawMaterialCategory(componentItem.inventory_category) &&
        (componentItem.material_form === "Hex" ||
          componentItem.material_form === "Hex / Profile Bar" ||
          componentItem.material_form === "Hex / Structural Profile");

      const cutLength = parseOptDec(req.body.cut_length);
      const kerfAllowance =
        req.body.kerf_allowance !== undefined
          ? parseOptDec(req.body.kerf_allowance)
          : isRoundBar || isHollowBar
            ? DEFAULT_ROUND_BAR_KERF_MM
            : isSheet
              ? DEFAULT_SHEET_KERF_MM
              : isBlock
                ? DEFAULT_BLOCK_KERF_MM
                : isHex
                  ? DEFAULT_HEX_KERF_MM
                  : null;
      const facingAllowance =
        req.body.facing_allowance !== undefined
          ? parseOptDec(req.body.facing_allowance)
          : isRoundBar || isHollowBar
            ? DEFAULT_ROUND_BAR_FACING_MM
            : isBlock
              ? DEFAULT_BLOCK_FACING_MM
              : isHex
                ? DEFAULT_HEX_FACING_MM
                : null;
      let cleanupAllowance =
        req.body.cleanup_allowance !== undefined
          ? parseOptDec(req.body.cleanup_allowance)
          : isBlock
            ? DEFAULT_BLOCK_CLEANUP_ALLOWANCE_MM
            : null;
      if (isBlock && (cleanupAllowance == null || !(Number(cleanupAllowance) > 0))) {
        cleanupAllowance = DEFAULT_BLOCK_CLEANUP_ALLOWANCE_MM;
      }
      const blockMode = req.body.block_mode || (isBlock ? "discrete" : null);
      const barOuterDiameter =
        req.body.bar_outer_diameter !== undefined
          ? parseOptDec(req.body.bar_outer_diameter)
          : (isRoundBar || isHollowBar) && componentItem.outer_diameter != null
            ? Number(componentItem.outer_diameter)
            : null;
      const barInnerDiameter =
        req.body.bar_inner_diameter !== undefined
          ? parseOptDec(req.body.bar_inner_diameter)
          : isHollowBar && componentItem.inner_diameter != null
            ? Number(componentItem.inner_diameter)
            : null;
      const sectionProfile =
        req.body.section_profile !== undefined
          ? parseOptDec(req.body.section_profile)
          : isHex && componentItem.section_profile != null
            ? Number(componentItem.section_profile)
            : null;

      const partLength = parseOptDec(req.body.part_length ?? (isSheet ? req.body.cut_length : null));
      const partWidth = parseOptDec(req.body.part_width);
      const partSpacing =
        req.body.part_spacing !== undefined
          ? parseOptDec(req.body.part_spacing)
          : isSheet
            ? DEFAULT_SHEET_SPACING_MM
            : null;
      const borderMargin =
        req.body.border_margin !== undefined
          ? parseOptDec(req.body.border_margin)
          : isSheet
            ? DEFAULT_SHEET_BORDER_MARGIN_MM
            : null;

      let calculatedGrossLength: number | null = null;
      let calculatedGrossWidth: number | null = null;
      let calculatedGrossHeight: number | null = null;
      let calculatedGrossArea: number | null = null;
      let calculatedNestingYield: number | null = null;
      let calculatedWeightKg: number | null = null;

      const densityGCm3 =
        req.body.density_g_cm3 !== undefined ? parseOptDec(req.body.density_g_cm3) : null;
      const stockLengthMm =
        req.body.stock_length_mm !== undefined
          ? parseOptDec(req.body.stock_length_mm)
          : (isRoundBar || isHollowBar) && componentItem.stock_length != null
            ? Number(componentItem.stock_length)
            : null;
      const pricePerKg =
        req.body.price_per_kg !== undefined ? parseOptDec(req.body.price_per_kg) : null;

      if ((isRoundBar || isHollowBar) && cutLength != null) {
        calculatedGrossLength = calculateRoundBarGrossLength(
          cutLength,
          kerfAllowance ?? DEFAULT_ROUND_BAR_KERF_MM,
          facingAllowance ?? DEFAULT_ROUND_BAR_FACING_MM
        );
        const effectiveOD = barOuterDiameter ?? (componentItem.outer_diameter != null ? Number(componentItem.outer_diameter) : 0);
        const effectiveDensity =
          densityGCm3 != null && densityGCm3 > 0
            ? densityGCm3
            : componentItem.material_density != null && Number(componentItem.material_density) > 0
              ? Number(componentItem.material_density)
              : resolveMaterialDensity(
                  (raw_material_grade_spec as string) || componentItem.material_grade
                );

        if (isHollowBar) {
          const effectiveID = barInnerDiameter ?? (componentItem.inner_diameter != null ? Number(componentItem.inner_diameter) : 0);
          calculatedWeightKg = calculateHollowBarWeightKg(effectiveOD, effectiveID, calculatedGrossLength, effectiveDensity);
        } else {
          calculatedWeightKg = calculateRoundBarWeightKg(effectiveOD, calculatedGrossLength, effectiveDensity);
        }
      } else if (isSheet && partLength != null && partWidth != null) {
        const sheetKerf = kerfAllowance ?? DEFAULT_SHEET_KERF_MM;
        const { grossAreaMm2 } = calculateSheetGrossPartDimensions(
          partLength,
          partWidth,
          partSpacing ?? DEFAULT_SHEET_SPACING_MM,
          sheetKerf
        );
        calculatedGrossArea = grossAreaMm2;
        const thk = componentItem.thickness != null ? Number(componentItem.thickness) : 0;
        const effectiveDensity = componentItem.material_density != null && Number(componentItem.material_density) > 0
          ? Number(componentItem.material_density)
          : resolveMaterialDensity(componentItem.material_grade);
        calculatedWeightKg = calculateSheetWeightKg(grossAreaMm2, thk, effectiveDensity);

        const sheetL = componentItem.length != null ? Number(componentItem.length) : null;
        const sheetW = componentItem.width != null ? Number(componentItem.width) : null;
        if (sheetL && sheetW) {
          const demand = calculateSheetStockDemand({
            jobQuantity: 1,
            partLength,
            partWidth,
            thickness: thk,
            sheetLength: sheetL,
            sheetWidth: sheetW,
            spacing: partSpacing,
            borderMargin,
            kerf: sheetKerf,
            density: effectiveDensity,
          });
          calculatedNestingYield = demand.partsPerSheet || null;
        }
      } else if (isBlock) {
        const itemL = componentItem.length != null ? Number(componentItem.length) : 0;
        const itemW = componentItem.width != null ? Number(componentItem.width) : 0;
        const itemH = componentItem.height != null ? Number(componentItem.height) : 0;
        const cleanup = cleanupAllowance ?? DEFAULT_BLOCK_CLEANUP_ALLOWANCE_MM;
        const effectiveDensity = componentItem.material_density != null && Number(componentItem.material_density) > 0
          ? Number(componentItem.material_density)
          : resolveMaterialDensity(componentItem.material_grade);

        if (blockMode === "cut" && cutLength != null && cutLength > 0) {
          const demand = calculateBlockStockDemand({
            jobQuantity: 1,
            length: itemL,
            width: itemW,
            height: itemH,
            cleanupAllowance: cleanup,
            mode: "cut",
            cutLength,
            kerf: kerfAllowance ?? DEFAULT_BLOCK_KERF_MM,
            facing: facingAllowance ?? DEFAULT_BLOCK_FACING_MM,
            density: effectiveDensity,
          });
          calculatedGrossLength = demand.grossLength;
          calculatedGrossWidth = demand.grossWidth;
          calculatedGrossHeight = demand.grossHeight;
          calculatedWeightKg = demand.weightPerPieceKg;
        } else {
          const dims = calculateBlockGrossDimensions(itemL, itemW, itemH, cleanup);
          calculatedGrossLength = dims.grossLength;
          calculatedGrossWidth = dims.grossWidth;
          calculatedGrossHeight = dims.grossHeight;
          calculatedWeightKg = calculateBlockWeightKg(dims.grossLength, dims.grossWidth, dims.grossHeight, effectiveDensity);
        }
      } else if (isHex && cutLength != null) {
        calculatedGrossLength = calculateHexGrossPieceLength(
          cutLength,
          kerfAllowance ?? DEFAULT_HEX_KERF_MM,
          facingAllowance ?? DEFAULT_HEX_FACING_MM
        );
        const effectiveAF = sectionProfile ?? (componentItem.section_profile != null ? Number(componentItem.section_profile) : 0);
        const effectiveDensity = componentItem.material_density != null && Number(componentItem.material_density) > 0
          ? Number(componentItem.material_density)
          : resolveMaterialDensity(componentItem.material_grade);
        calculatedWeightKg = calculateHexWeightKg(effectiveAF, calculatedGrossLength, effectiveDensity);
      }

      const bom = bomRepo.create({
        parentItemId: parent_item_id,
        componentItemId: component_item_id,
        quantityPerUnit: Number(quantity_per_unit),
        unitOfMeasure: unit_of_measure || null,
        notes: notes || null,
        includeCostInBom: defaultIncludeCost,
        unitPrice: unit_price != null && unit_price !== "" ? Number(unit_price) : null,
        rawShelfLifeDays:
          raw_shelf_life_days !== undefined && raw_shelf_life_days !== null && raw_shelf_life_days !== ""
            ? parseInt(raw_shelf_life_days)
            : null,
        rawHazardousFlag:
          raw_hazardous_flag !== undefined && raw_hazardous_flag !== null
            ? raw_hazardous_flag === true || raw_hazardous_flag === "true"
            : null,
        rawStorageTemperature: raw_storage_temperature || null,
        rawMaterialGradeSpec: raw_material_grade_spec || null,
        rawMaterialNotes: raw_material_notes || null,
        toolDiameter: seededDiameter,
        toolLength: seededLength,
        toolRadius: seededRadius,
        toolMinRegrindCount: seededMinRegrind,
        cutLength,
        kerfAllowance,
        facingAllowance,
        cleanupAllowance,
        blockMode,
        barOuterDiameter,
        barInnerDiameter,
        sectionProfile,
        partLength,
        partWidth,
        partSpacing,
        borderMargin,
        calculatedGrossLength,
        calculatedGrossWidth,
        calculatedGrossHeight,
        calculatedGrossArea,
        calculatedNestingYield,
        calculatedWeightKg,
        densityGCm3,
        stockLengthMm,
        pricePerKg,
      });

      await bomRepo.save(bom);

      // Trigger MRP recalculation for affected Production Jobs (non-blocking)
      try {
        const { MRPRecalculationService } = await import("../services/mrpRecalculationService.js");
        await MRPRecalculationService.recalculateForBOMUpdate(bom.parentItemId);
      } catch (recalcErr) {
        console.warn("[BOM] MRP recalculation skipped or failed:", recalcErr);
        // Do not fail the BOM creation if recalculation is unavailable
      }

      res.json({
        ok: true,
        message: "BOM entry created successfully",
        bom: {
          id: bom.id,
          parentItemId: bom.parentItemId,
          componentItemId: bom.componentItemId,
          quantityPerUnit: Number(bom.quantityPerUnit),
          unitOfMeasure: bom.unitOfMeasure,
          notes: bom.notes,
          rawOverrides: {
            shelf_life_days: bom.rawShelfLifeDays,
            hazardous_flag: bom.rawHazardousFlag,
            storage_temperature: bom.rawStorageTemperature,
            material_grade_spec: bom.rawMaterialGradeSpec,
            material_notes: bom.rawMaterialNotes,
          },
        },
      });
    } catch (err) {
      console.error("Error creating BOM:", err);
      res.status(500).json({ ok: false, message: "Error creating BOM" });
    }
  },

  /**
   * Update BOM entry
   * PUT /api/bom/:id
   */
  async updateBOM(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      if (Number.isNaN(id)) {
        return res.status(400).json({ ok: false, message: "Invalid BOM id" });
      }

      const bomRepo = AppDataSource.getRepository(BOM);
      const bom = await bomRepo.findOne({ where: { id } });

      if (!bom) {
        return res.status(404).json({ ok: false, message: "BOM entry not found" });
      }

      const {
        quantity_per_unit,
        unit_of_measure,
        notes,
        raw_shelf_life_days,
        raw_hazardous_flag,
        raw_storage_temperature,
        raw_material_grade_spec,
        raw_material_notes,
        include_cost_in_bom,
        unit_price,
        tool_diameter,
        tool_length,
        tool_radius,
        tool_min_regrind_count,
      } = req.body;

      if (quantity_per_unit !== undefined) {
        bom.quantityPerUnit = Number(quantity_per_unit);
      }
      if (unit_of_measure !== undefined) {
        bom.unitOfMeasure = unit_of_measure;
      }
      if (notes !== undefined) {
        bom.notes = notes;
      }
      if (raw_shelf_life_days !== undefined) {
        bom.rawShelfLifeDays =
          raw_shelf_life_days !== null && raw_shelf_life_days !== ""
            ? parseInt(raw_shelf_life_days)
            : null;
      }
      if (raw_hazardous_flag !== undefined) {
        bom.rawHazardousFlag =
          raw_hazardous_flag !== null
            ? raw_hazardous_flag === true || raw_hazardous_flag === "true"
            : null;
      }
      if (raw_storage_temperature !== undefined) {
        bom.rawStorageTemperature = raw_storage_temperature || null;
      }
      if (raw_material_grade_spec !== undefined) {
        bom.rawMaterialGradeSpec = raw_material_grade_spec || null;
      }
      if (raw_material_notes !== undefined) {
        bom.rawMaterialNotes = raw_material_notes || null;
      }
      if (include_cost_in_bom !== undefined) {
        bom.includeCostInBom = include_cost_in_bom === true || include_cost_in_bom === "true";
      }
      if (unit_price !== undefined) {
        bom.unitPrice = unit_price != null && unit_price !== "" ? Number(unit_price) : null;
      }
      const parseOptDec = (raw: unknown): number | null => {
        if (raw == null || String(raw).trim() === "") return null;
        const n = Number(raw);
        return Number.isFinite(n) ? n : null;
      };
      if (tool_diameter !== undefined) bom.toolDiameter = parseOptDec(tool_diameter);
      if (tool_length !== undefined) bom.toolLength = parseOptDec(tool_length);
      if (tool_radius !== undefined) bom.toolRadius = parseOptDec(tool_radius);
      if (tool_min_regrind_count !== undefined) {
        bom.toolMinRegrindCount =
          tool_min_regrind_count != null && String(tool_min_regrind_count).trim() !== ""
            ? parseInt(String(tool_min_regrind_count), 10) || null
            : null;
      }
      if (req.body.cut_length !== undefined) bom.cutLength = parseOptDec(req.body.cut_length);
      if (req.body.kerf_allowance !== undefined) bom.kerfAllowance = parseOptDec(req.body.kerf_allowance);
      if (req.body.facing_allowance !== undefined) bom.facingAllowance = parseOptDec(req.body.facing_allowance);
      if (req.body.bar_outer_diameter !== undefined) bom.barOuterDiameter = parseOptDec(req.body.bar_outer_diameter);
      if (req.body.bar_inner_diameter !== undefined) bom.barInnerDiameter = parseOptDec(req.body.bar_inner_diameter);
      if (req.body.density_g_cm3 !== undefined) bom.densityGCm3 = parseOptDec(req.body.density_g_cm3);
      if (req.body.stock_length_mm !== undefined) bom.stockLengthMm = parseOptDec(req.body.stock_length_mm);
      if (req.body.price_per_kg !== undefined) bom.pricePerKg = parseOptDec(req.body.price_per_kg);
      if (req.body.min_reusable_mm !== undefined) bom.minReusableMm = parseOptDec(req.body.min_reusable_mm);
      if (req.body.price_basis !== undefined) {
        const basisRaw = req.body.price_basis ? String(req.body.price_basis).trim() : null;
        if (
          basisRaw &&
          basisRaw !== "per_kg" &&
          basisRaw !== "per_billet" &&
          basisRaw !== "per_sheet"
        ) {
          return res.status(400).json({
            ok: false,
            message: "price_basis must be per_kg, per_billet, or per_sheet",
          });
        }
        bom.priceBasis = basisRaw;
      }
      if (req.body.parts_per_sheet_override !== undefined) {
        bom.partsPerSheetOverride =
          req.body.parts_per_sheet_override != null &&
          String(req.body.parts_per_sheet_override).trim() !== ""
            ? parseInt(String(req.body.parts_per_sheet_override), 10) || null
            : null;
      }
      if (req.body.parts_per_billet !== undefined) {
        bom.partsPerBillet =
          req.body.parts_per_billet != null && String(req.body.parts_per_billet).trim() !== ""
            ? parseInt(String(req.body.parts_per_billet), 10) || null
            : null;
      }
      if (req.body.base_unit_price !== undefined) bom.baseUnitPrice = parseOptDec(req.body.base_unit_price);
      if (req.body.scrap_cost !== undefined) bom.scrapCost = parseOptDec(req.body.scrap_cost);
      if (req.body.formula_qty !== undefined) {
        bom.formulaQty =
          req.body.formula_qty != null && String(req.body.formula_qty).trim() !== ""
            ? parseInt(String(req.body.formula_qty), 10) || null
            : null;
      }
      if (req.body.billet_x_mm !== undefined) bom.billetXMm = parseOptDec(req.body.billet_x_mm);
      if (req.body.billet_y_mm !== undefined) bom.billetYMm = parseOptDec(req.body.billet_y_mm);
      if (req.body.billet_z_mm !== undefined) bom.billetZMm = parseOptDec(req.body.billet_z_mm);
      if (req.body.part_length !== undefined) bom.partLength = parseOptDec(req.body.part_length);
      if (req.body.part_width !== undefined) bom.partWidth = parseOptDec(req.body.part_width);
      if (req.body.part_spacing !== undefined) bom.partSpacing = parseOptDec(req.body.part_spacing);
      if (req.body.border_margin !== undefined) bom.borderMargin = parseOptDec(req.body.border_margin);
      if (req.body.cleanup_allowance !== undefined) bom.cleanupAllowance = parseOptDec(req.body.cleanup_allowance);
      if (req.body.block_mode !== undefined) bom.blockMode = req.body.block_mode;
      if (req.body.section_profile !== undefined) bom.sectionProfile = parseOptDec(req.body.section_profile);
      if (req.body.section_area_mm2 !== undefined) {
        bom.sectionAreaMm2 = parseOptDec(req.body.section_area_mm2);
      }

      const componentItem = await AppDataSource.getRepository(Item).findOne({ where: { id: bom.componentItemId } });
      const isRoundBar =
        componentItem &&
        isRawMaterialCategory(componentItem.inventory_category) &&
        componentItem.material_form === "Round Bar";
      const isHollowBar =
        componentItem &&
        isRawMaterialCategory(componentItem.inventory_category) &&
        componentItem.material_form === "Hollow Bar";
      const isSheet =
        componentItem &&
        isRawMaterialCategory(componentItem.inventory_category) &&
        (componentItem.material_form === "Sheet" || componentItem.material_form === "Sheet / Plate");
      const isBlock =
        componentItem &&
        isRawMaterialCategory(componentItem.inventory_category) &&
        (componentItem.material_form === "Block" || componentItem.material_form === "Billet / Block / Flat");
      const isHex =
        componentItem &&
        isRawMaterialCategory(componentItem.inventory_category) &&
        (componentItem.material_form === "Hex" ||
          componentItem.material_form === "Hex / Profile Bar" ||
          componentItem.material_form === "Hex / Structural Profile");

      if ((isRoundBar || isHollowBar) && bom.cutLength != null) {
        const kerf = bom.kerfAllowance != null ? Number(bom.kerfAllowance) : DEFAULT_ROUND_BAR_KERF_MM;
        const facing = bom.facingAllowance != null ? Number(bom.facingAllowance) : DEFAULT_ROUND_BAR_FACING_MM;
        bom.calculatedGrossLength = calculateRoundBarGrossLength(Number(bom.cutLength), kerf, facing);

        const effectiveOD = bom.barOuterDiameter ?? (componentItem.outer_diameter != null ? Number(componentItem.outer_diameter) : 0);
        const effectiveDensity =
          bom.densityGCm3 != null && Number(bom.densityGCm3) > 0
            ? Number(bom.densityGCm3)
            : componentItem.material_density != null && Number(componentItem.material_density) > 0
              ? Number(componentItem.material_density)
              : resolveMaterialDensity(
                  bom.rawMaterialGradeSpec || componentItem.material_grade
                );

        if (isHollowBar) {
          const effectiveID = bom.barInnerDiameter ?? (componentItem.inner_diameter != null ? Number(componentItem.inner_diameter) : 0);
          bom.calculatedWeightKg = calculateHollowBarWeightKg(effectiveOD, effectiveID, bom.calculatedGrossLength, effectiveDensity);
        } else {
          bom.calculatedWeightKg = calculateRoundBarWeightKg(effectiveOD, bom.calculatedGrossLength, effectiveDensity);
        }
      } else if (isHex && bom.cutLength != null) {
        const kerf = bom.kerfAllowance != null ? Number(bom.kerfAllowance) : DEFAULT_HEX_KERF_MM;
        const facing = bom.facingAllowance != null ? Number(bom.facingAllowance) : DEFAULT_HEX_FACING_MM;
        bom.calculatedGrossLength = calculateHexGrossPieceLength(Number(bom.cutLength), kerf, facing);
        const effectiveAF = bom.sectionProfile ?? (componentItem.section_profile != null ? Number(componentItem.section_profile) : 0);
        const effectiveDensity = componentItem.material_density != null && Number(componentItem.material_density) > 0
          ? Number(componentItem.material_density)
          : resolveMaterialDensity(componentItem.material_grade);
        bom.calculatedWeightKg = calculateHexWeightKg(effectiveAF, bom.calculatedGrossLength, effectiveDensity);
      } else if (isSheet && (bom.partLength != null || bom.cutLength != null) && bom.partWidth != null) {
        const pL = bom.partLength != null ? Number(bom.partLength) : Number(bom.cutLength);
        const pW = Number(bom.partWidth);
        const spacing = bom.partSpacing != null ? Number(bom.partSpacing) : DEFAULT_SHEET_SPACING_MM;
        const margin = bom.borderMargin != null ? Number(bom.borderMargin) : DEFAULT_SHEET_BORDER_MARGIN_MM;
        const sheetKerf = bom.kerfAllowance != null ? Number(bom.kerfAllowance) : DEFAULT_SHEET_KERF_MM;

        const { grossAreaMm2 } = calculateSheetGrossPartDimensions(pL, pW, spacing, sheetKerf);
        bom.calculatedGrossArea = grossAreaMm2;
        const thk = componentItem.thickness != null ? Number(componentItem.thickness) : 0;
        const effectiveDensity = componentItem.material_density != null && Number(componentItem.material_density) > 0
          ? Number(componentItem.material_density)
          : resolveMaterialDensity(componentItem.material_grade);
        bom.calculatedWeightKg = calculateSheetWeightKg(grossAreaMm2, thk, effectiveDensity);

        const sheetL = componentItem.length != null ? Number(componentItem.length) : null;
        const sheetW = componentItem.width != null ? Number(componentItem.width) : null;
        if (sheetL && sheetW) {
          const demand = calculateSheetStockDemand({
            jobQuantity: 1,
            partLength: pL,
            partWidth: pW,
            thickness: thk,
            sheetLength: sheetL,
            sheetWidth: sheetW,
            spacing,
            borderMargin: margin,
            kerf: sheetKerf,
            density: effectiveDensity,
          });
          bom.calculatedNestingYield = demand.partsPerSheet || null;
        }
      } else if (isBlock) {
        const itemL = componentItem.length != null ? Number(componentItem.length) : 0;
        const itemW = componentItem.width != null ? Number(componentItem.width) : 0;
        const itemH = componentItem.height != null ? Number(componentItem.height) : 0;
        const cleanup = bom.cleanupAllowance != null ? Number(bom.cleanupAllowance) : DEFAULT_BLOCK_CLEANUP_ALLOWANCE_MM;
        const effectiveDensity = componentItem.material_density != null && Number(componentItem.material_density) > 0
          ? Number(componentItem.material_density)
          : resolveMaterialDensity(componentItem.material_grade);

        if (bom.blockMode === "cut" && bom.cutLength != null && Number(bom.cutLength) > 0) {
          const demand = calculateBlockStockDemand({
            jobQuantity: 1,
            length: itemL,
            width: itemW,
            height: itemH,
            cleanupAllowance: cleanup,
            mode: "cut",
            cutLength: Number(bom.cutLength),
            kerf: bom.kerfAllowance != null ? Number(bom.kerfAllowance) : DEFAULT_BLOCK_KERF_MM,
            facing: bom.facingAllowance != null ? Number(bom.facingAllowance) : DEFAULT_BLOCK_FACING_MM,
            density: effectiveDensity,
          });
          bom.calculatedGrossLength = demand.grossLength;
          bom.calculatedGrossWidth = demand.grossWidth;
          bom.calculatedGrossHeight = demand.grossHeight;
          bom.calculatedWeightKg = demand.weightPerPieceKg;
        } else {
          const dims = calculateBlockGrossDimensions(itemL, itemW, itemH, cleanup);
          bom.calculatedGrossLength = dims.grossLength;
          bom.calculatedGrossWidth = dims.grossWidth;
          bom.calculatedGrossHeight = dims.grossHeight;
          bom.calculatedWeightKg = calculateBlockWeightKg(dims.grossLength, dims.grossWidth, dims.grossHeight, effectiveDensity);
        }
      }

      await bomRepo.save(bom);

      // Trigger MRP recalculation for affected Production Jobs (non-blocking)
      try {
        const { MRPRecalculationService } = await import("../services/mrpRecalculationService.js");
        await MRPRecalculationService.recalculateForBOMUpdate(bom.parentItemId);
      } catch (recalcErr) {
        console.warn("[BOM] MRP recalculation skipped or failed:", recalcErr);
        // Do not fail the BOM update if recalculation is unavailable
      }

      res.json({
        ok: true,
        message: "BOM entry updated successfully",
        bom: {
          id: bom.id,
          parentItemId: bom.parentItemId,
          componentItemId: bom.componentItemId,
          quantityPerUnit: Number(bom.quantityPerUnit),
          unitOfMeasure: bom.unitOfMeasure,
          notes: bom.notes,
          rawOverrides: {
            shelf_life_days: bom.rawShelfLifeDays,
            hazardous_flag: bom.rawHazardousFlag,
            storage_temperature: bom.rawStorageTemperature,
            material_grade_spec: bom.rawMaterialGradeSpec,
            material_notes: bom.rawMaterialNotes,
          },
          toolOverrides: {
            diameter: bom.toolDiameter != null ? Number(bom.toolDiameter) : null,
            length: bom.toolLength != null ? Number(bom.toolLength) : null,
            radius: bom.toolRadius != null ? Number(bom.toolRadius) : null,
            min_regrind_count: bom.toolMinRegrindCount,
          },
        },
      });
    } catch (err) {
      console.error("Error updating BOM:", err);
      res.status(500).json({ ok: false, message: "Error updating BOM" });
    }
  },

  /**
   * Delete BOM entry
   * DELETE /api/bom/:id
   */
  async deleteBOM(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      if (Number.isNaN(id)) {
        return res.status(400).json({ ok: false, message: "Invalid BOM id" });
      }

      const bomRepo = AppDataSource.getRepository(BOM);
      const bom = await bomRepo.findOne({ where: { id } });

      if (!bom) {
        return res.status(404).json({ ok: false, message: "BOM entry not found" });
      }

      const parentItemId = bom.parentItemId;
      await bomRepo.remove(bom);

      // Trigger MRP recalculation for affected Production Jobs (non-blocking)
      try {
        const { MRPRecalculationService } = await import("../services/mrpRecalculationService.js");
        await MRPRecalculationService.recalculateForBOMUpdate(parentItemId);
      } catch (recalcErr) {
        console.warn("[BOM] MRP recalculation skipped or failed after delete:", recalcErr);
      }

      res.json({ ok: true, message: "BOM entry deleted successfully" });
    } catch (err) {
      console.error("Error deleting BOM:", err);
      res.status(500).json({ ok: false, message: "Error deleting BOM" });
    }
  },

  /**
   * Explode BOM - Calculate component demand for a quantity of parent item
   * POST /api/bom/explode
   * Body: { item_id, quantity }
   */
  async explodeBOM(req: Request, res: Response) {
    try {
      const item_id = Number(req.body.item_id ?? req.body.itemId);
      const quantity = Number(req.body.quantity ?? 1);

      if (!item_id || Number.isNaN(item_id)) {
        return res.status(400).json({
          ok: false,
          message: "item_id and quantity are required",
        });
      }

      const bomRepo = AppDataSource.getRepository(BOM);
      const bomEntries = await bomRepo.find({
        where: { parentItemId: item_id },
        relations: ["componentItem", "componentItem.vendor"],
      });

      const componentDemand = bomEntries.map((bom) => {
        const comp = bom.componentItem;
        const unitPrice =
          bom.unitPrice != null
            ? Number(bom.unitPrice)
            : Number(comp.default_unit_price ?? comp.perUnitPrice ?? 0);
        const qtyPerUnit = Number(bom.quantityPerUnit);
        const stockLength = effectiveToolingStockLength(bom.toolLength, comp?.tooling_length);
        const minRegrind = effectiveToolingMinRegrind(
          bom.toolMinRegrindCount,
          comp?.tooling_min_regrind_count
        );
        const totalDemand = isRawMaterialCategory(comp?.inventory_category)
          ? resolveRawMaterialStockDemand({
              inventoryCategory: comp?.inventory_category,
              materialForm: comp?.material_form,
              quantityPerUnit: qtyPerUnit,
              parentQuantity: quantity,
              cutLength: bom.cutLength,
              kerf: bom.kerfAllowance,
              facing: bom.facingAllowance,
              outerDiameter: bom.barOuterDiameter ?? comp?.outer_diameter,
              innerDiameter: bom.barInnerDiameter ?? comp?.inner_diameter,
              stockLength: comp?.stock_length,
              sectionProfile: bom.sectionProfile ?? comp?.section_profile,
              partLength: bom.partLength ?? bom.cutLength,
              partWidth: bom.partWidth,
              thickness: comp?.thickness != null ? Number(comp.thickness) : null,
              sheetLength: comp?.length != null ? Number(comp.length) : null,
              sheetWidth: comp?.width != null ? Number(comp.width) : null,
              spacing: bom.partSpacing,
              borderMargin: bom.borderMargin,
              blockMode: bom.blockMode,
              cleanupAllowance: bom.cleanupAllowance,
              blockLength: comp?.length != null ? Number(comp.length) : null,
              blockWidth: comp?.width != null ? Number(comp.width) : null,
              blockHeight: comp?.height != null ? Number(comp.height) : null,
              density: comp?.material_density != null ? Number(comp.material_density) : null,
            })
          : resolveToolingStockDemand({
              inventoryCategory: comp?.inventory_category,
              toolingRegrindable: comp?.tooling_regrindable,
              quantityPerUnit: qtyPerUnit,
              parentQuantity: quantity,
              stockLength,
              minRegrind,
            });

        return {
          id: bom.id,
          componentItemId: bom.componentItemId,
          componentItem: {
            id: comp.id,
            itemId: comp.itemId,
            itemName: comp.itemName,
            itemSubtitle: comp.itemSubtitle,
            itemImage: comp.itemImage,
            itemType: comp.item_type,
            unit_of_measure: comp.unit_of_measure,
            inventory_category: comp.inventory_category,
            material_form: comp.material_form || null,
            tooling_regrindable: Boolean(comp.tooling_regrindable),
            consumables_reorderable: Boolean(comp.consumables_reorderable),
          },
          isToolingComponent: isToolingCategory(comp.inventory_category),
          isConsumablesComponent: isConsumablesHardware(comp.inventory_category),
          isRawMaterialComponent: isRawMaterialCategory(comp.inventory_category),
          material_form: comp.material_form || null,
          isRoundBar: isRawMaterialCategory(comp.inventory_category) && comp.material_form === "Round Bar",
          roundBar: {
            cutLength: bom.cutLength != null ? Number(bom.cutLength) : null,
            kerfAllowance: bom.kerfAllowance != null ? Number(bom.kerfAllowance) : DEFAULT_ROUND_BAR_KERF_MM,
            facingAllowance: bom.facingAllowance != null ? Number(bom.facingAllowance) : DEFAULT_ROUND_BAR_FACING_MM,
            barOuterDiameter: bom.barOuterDiameter != null
              ? Number(bom.barOuterDiameter)
              : comp.outer_diameter != null
                ? Number(comp.outer_diameter)
                : null,
            grossCutLength: bom.calculatedGrossLength != null
              ? Number(bom.calculatedGrossLength)
              : bom.cutLength != null
                ? calculateRoundBarGrossLength(
                    Number(bom.cutLength),
                    bom.kerfAllowance != null ? Number(bom.kerfAllowance) : DEFAULT_ROUND_BAR_KERF_MM,
                    bom.facingAllowance != null ? Number(bom.facingAllowance) : DEFAULT_ROUND_BAR_FACING_MM
                  )
                : null,
            calculatedWeightKg: bom.calculatedWeightKg != null ? Number(bom.calculatedWeightKg) : null,
            stockLength: comp.stock_length != null ? Number(comp.stock_length) : null,
            materialGrade: comp.material_grade || null,
            materialDensity: comp.material_density != null ? Number(comp.material_density) : resolveMaterialDensity(comp.material_grade),
          },
          quantityPerUnit: qtyPerUnit,
          totalDemand,
          totalQuantity: totalDemand,
          unitOfMeasure: bom.unitOfMeasure,
          unit_of_measure: bom.unitOfMeasure,
          unitPrice,
          notes: bom.notes,
          includeCostInBom: bom.includeCostInBom !== false,
        };
      });

      res.json({
        ok: true,
        parentItemId: item_id,
        parentQuantity: quantity,
        componentDemand,
        explosion: componentDemand,
      });
    } catch (err) {
      console.error("Error exploding BOM:", err);
      res.status(500).json({ ok: false, message: "Error exploding BOM" });
    }
  },

  /**
   * Whole-BOM material suggestion (advisory; does not mutate BOM).
   * POST /api/bom/suggestion
   * Body: { itemId, assemblyQty }
   */
  async postBomSuggestion(req: Request, res: Response) {
    try {
      const itemId = Number(req.body.itemId ?? req.body.item_id);
      const assemblyQty = Number(req.body.assemblyQty ?? req.body.assembly_qty ?? 1);
      if (!itemId || Number.isNaN(itemId)) {
        return res.status(400).json({ ok: false, message: "itemId is required" });
      }
      const result = await computeWholeBomSuggestionForItem(
        itemId,
        Math.max(1, Math.min(500, Math.round(assemblyQty) || 1))
      );
      return res.json({ ok: true, ...result });
    } catch (err) {
      console.error("postBomSuggestion:", err);
      return res.status(500).json({ ok: false, message: "Failed to compute BOM suggestion" });
    }
  },
};

