import { AppDataSource } from "../config/data-source";
import { BOM } from "../entity/BOM";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { Item } from "../entity/Item";
import { In } from "typeorm";
import {
  effectiveToolingMinRegrind,
  effectiveToolingStockLength,
  resolveToolingStockDemand,
} from "../utils/toolingConsumption";
import { resolveRawMaterialStockDemand } from "../utils/rawMaterialConsumption";
import { resolveJobCatalogItemId } from "../utils/resolveJobCatalogItemId";

function resolveLineStockDemand(opts: {
  inventoryCategory?: string | null;
  toolingRegrindable?: boolean | null;
  quantityPerUnit: number;
  parentQuantity: number;
  stockLength?: number | null;
  minRegrind?: number | null;
  materialForm?: string | null;
  cutLength?: number | null;
  kerf?: number | null;
  facing?: number | null;
  outerDiameter?: number | null;
  innerDiameter?: number | null;
  barStockLength?: number | null;
  sectionProfile?: number | null;
  partLength?: number | null;
  partWidth?: number | null;
  thickness?: number | null;
  sheetLength?: number | null;
  sheetWidth?: number | null;
  spacing?: number | null;
  borderMargin?: number | null;
  blockMode?: string | null;
  cleanupAllowance?: number | null;
  blockLength?: number | null;
  blockWidth?: number | null;
  blockHeight?: number | null;
  density?: number | null;
}): number {
  if (String(opts.inventoryCategory || "").trim() === "Raw Material") {
    return resolveRawMaterialStockDemand({
      inventoryCategory: opts.inventoryCategory,
      materialForm: opts.materialForm,
      quantityPerUnit: opts.quantityPerUnit,
      parentQuantity: opts.parentQuantity,
      cutLength: opts.cutLength,
      kerf: opts.kerf,
      facing: opts.facing,
      outerDiameter: opts.outerDiameter,
      innerDiameter: opts.innerDiameter,
      stockLength: opts.barStockLength,
      sectionProfile: opts.sectionProfile,
      partLength: opts.partLength,
      partWidth: opts.partWidth,
      thickness: opts.thickness,
      sheetLength: opts.sheetLength,
      sheetWidth: opts.sheetWidth,
      spacing: opts.spacing,
      borderMargin: opts.borderMargin,
      blockMode: opts.blockMode,
      cleanupAllowance: opts.cleanupAllowance,
      blockLength: opts.blockLength,
      blockWidth: opts.blockWidth,
      blockHeight: opts.blockHeight,
      density: opts.density,
    });
  }
  return resolveToolingStockDemand({
    inventoryCategory: opts.inventoryCategory,
    toolingRegrindable: opts.toolingRegrindable,
    quantityPerUnit: opts.quantityPerUnit,
    parentQuantity: opts.parentQuantity,
    stockLength: opts.stockLength,
    minRegrind: opts.minRegrind,
  });
}

/**
 * BOM Explosion Service
 * Calculates component demand from Production Jobs and Sales Orders
 */
export class BOMExplosionService {
  /**
   * Explode BOM for a specific item and quantity
   * Returns component demand breakdown
   */
  static async explodeBOMForItem(itemId: number, quantity: number): Promise<Array<{
    componentItemId: number;
    componentItem: Item;
    quantityPerUnit: number;
    totalDemand: number;
    unitOfMeasure: string | null;
  }>> {
    const bomRepo = AppDataSource.getRepository(BOM);
    const bomEntries = await bomRepo.find({
      where: { parentItemId: itemId },
      relations: ["componentItem"],
    });

    if (bomEntries.length === 0) {
      console.warn(`[BOMExplosion] No BOM entries for item ${itemId}`);
    }

    return bomEntries.map((bom) => {
      const comp = bom.componentItem;
      const qtyPerUnit = Number(bom.quantityPerUnit);
      const stockLength = effectiveToolingStockLength(bom.toolLength, comp?.tooling_length);
      const minRegrind = effectiveToolingMinRegrind(
        bom.toolMinRegrindCount,
        comp?.tooling_min_regrind_count
      );
      const totalDemand = resolveLineStockDemand({
        inventoryCategory: comp?.inventory_category,
        toolingRegrindable: comp?.tooling_regrindable,
        quantityPerUnit: qtyPerUnit,
        parentQuantity: quantity,
        stockLength,
        minRegrind,
        materialForm: comp?.material_form,
        cutLength: bom.cutLength,
        kerf: bom.kerfAllowance,
        facing: bom.facingAllowance,
        outerDiameter: bom.barOuterDiameter ?? comp?.outer_diameter,
        innerDiameter: bom.barInnerDiameter ?? comp?.inner_diameter,
        barStockLength:
          bom.stockLengthMm != null && Number(bom.stockLengthMm) > 0
            ? Number(bom.stockLengthMm)
            : comp?.stock_length,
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
      });

      return {
        componentItemId: bom.componentItemId,
        componentItem: comp,
        quantityPerUnit: qtyPerUnit,
        totalDemand,
        unitOfMeasure: bom.unitOfMeasure,
      };
    });
  }

  /**
   * Explode BOM for a Production Job
   * Calculates component demand for a specific Production Job
   */
  static async explodeBOMForJob(jobId: number): Promise<Array<{
    componentItemId: number;
    componentItem: Item;
    quantityPerUnit: number;
    totalDemand: number;
    jobId: number;
    unitOfMeasure: string | null;
  }>> {
    const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
    const job = await jobRepo.findOne({
      where: { id: jobId },
      relations: ["item"],
    });

    if (!job) return [];

    const jobQuantity = job.ordered_qty !== undefined && job.ordered_qty !== null ? Number(job.ordered_qty) : Number(job.item?.quantity || 1);

    // Prioritize snapshot: historical jobs must retain their own snapshotted BOM components
    if (Array.isArray(job.bomSnapshot) && job.bomSnapshot.length > 0) {
      const compIds = job.bomSnapshot.map((b: any) => b.componentItemId).filter(Boolean);
      const compItems = compIds.length > 0
        ? await AppDataSource.getRepository(Item).find({ where: { id: In(compIds) } })
        : [];
      const compItemMap = new Map(compItems.map((i) => [i.id, i]));

      return job.bomSnapshot.map((b: any) => {
        const componentItem = compItemMap.get(b.componentItemId) || ({
          id: b.componentItemId,
          itemName: b.componentItemName || `Component #${b.componentItemId}`,
          itemId: b.componentItemCode || `ITEM-${b.componentItemId}`,
          unit_of_measure: b.unitOfMeasure || null,
          inventory_category: b.inventoryCategory || null,
          tooling_regrindable: b.toolingRegrindable ?? false,
          tooling_length: b.toolLength ?? null,
          tooling_min_regrind_count: b.toolMinRegrindCount ?? null,
        } as unknown as Item);
        const qtyPerUnit = Number(b.quantityPerUnit || 1);
        const stockLength = effectiveToolingStockLength(
          b.toolLength,
          componentItem?.tooling_length
        );
        const minRegrind = effectiveToolingMinRegrind(
          b.toolMinRegrindCount,
          componentItem?.tooling_min_regrind_count
        );
        const inventoryCategory =
          b.inventoryCategory ?? componentItem?.inventory_category ?? null;
        const toolingRegrindable =
          b.toolingRegrindable != null
            ? !!b.toolingRegrindable
            : !!componentItem?.tooling_regrindable;

        return {
          componentItemId: b.componentItemId,
          componentItem,
          quantityPerUnit: qtyPerUnit,
          totalDemand: resolveLineStockDemand({
            inventoryCategory,
            toolingRegrindable,
            quantityPerUnit: qtyPerUnit,
            parentQuantity: jobQuantity,
            stockLength,
            minRegrind,
            materialForm: b.materialForm ?? (componentItem as any)?.material_form,
            cutLength: b.cutLength,
            kerf: b.kerfAllowance,
            facing: b.facingAllowance,
            outerDiameter: b.barOuterDiameter ?? b.outerDiameter ?? (componentItem as any)?.outer_diameter,
            innerDiameter: b.barInnerDiameter ?? b.innerDiameter ?? (componentItem as any)?.inner_diameter,
            barStockLength: b.stockLength ?? (componentItem as any)?.stock_length,
            sectionProfile: b.sectionProfile ?? (componentItem as any)?.section_profile,
            partLength: b.partLength ?? b.cutLength,
            partWidth: b.partWidth,
            thickness: b.thickness ?? ((componentItem as any)?.thickness != null ? Number((componentItem as any).thickness) : null),
            sheetLength: b.sheetLength ?? ((componentItem as any)?.length != null ? Number((componentItem as any).length) : null),
            sheetWidth: b.sheetWidth ?? ((componentItem as any)?.width != null ? Number((componentItem as any).width) : null),
            spacing: b.partSpacing,
            borderMargin: b.borderMargin,
            blockMode: b.blockMode,
            cleanupAllowance: b.cleanupAllowance,
            blockLength: b.sheetLength ?? ((componentItem as any)?.length != null ? Number((componentItem as any).length) : null),
            blockWidth: b.sheetWidth ?? ((componentItem as any)?.width != null ? Number((componentItem as any).width) : null),
            blockHeight: b.height ?? ((componentItem as any)?.height != null ? Number((componentItem as any).height) : null),
            density: b.materialDensity ?? ((componentItem as any)?.material_density != null ? Number((componentItem as any).material_density) : null),
          }),
          jobId: job.id,
          unitOfMeasure: b.unitOfMeasure || componentItem?.unit_of_measure || null,
        };
      });
    }
    
    let catalogItemId = await resolveJobCatalogItemId(job, jobId);
    if (!catalogItemId && job.item?.itemTitle) {
      const itemRepo = AppDataSource.getRepository(Item);
      const matched = await itemRepo.findOne({
        where: [
          { itemName: job.item.itemTitle },
          { itemId: job.item.itemTitle },
          { itemSubtitle: job.item.itemTitle },
        ],
        select: ["id"],
      });
      if (matched) {
        catalogItemId = matched.id;
        try {
          await AppDataSource.getRepository(SalesOrderItem).update(job.item.id, { itemId: matched.id });
          job.item.itemId = matched.id;
        } catch {
          // ignore error
        }
      }
    }

    if (!catalogItemId) return [];

    const itemRepo = AppDataSource.getRepository(Item);
    const parentItem = await itemRepo.findOne({
      where: { id: catalogItemId },
    });

    if (!parentItem) return [];

    const componentDemand = await this.explodeBOMForItem(parentItem.id, jobQuantity);

    return componentDemand.map(demand => ({
      ...demand,
      jobId: job.id,
    }));
  }

  /**
   * Get total component demand for a Buy item from all Production Jobs
   * This is used in Purchase Planning to calculate To-Buy
   */
  static async getTotalComponentDemand(componentItemId: number): Promise<{
    totalDemand: number;
    demandSources: Array<{
      type: "Job" | "SO";
      sourceId: number;
      parentItemId: number;
      parentItemName: string;
      quantity: number;
      dueDate: string | null;
      startDate: string | null;
    }>;
  }> {
    try {
      const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
      const soItemRepo = AppDataSource.getRepository(SalesOrderItem);
      const bomRepo = AppDataSource.getRepository(BOM);
      const itemRepo = AppDataSource.getRepository(Item);

    // Get all active / in-progress Production Jobs (filter by job_type = "Production")
    let activeJobs;
    try {
      activeJobs = await jobRepo.find({
        where: { 
          status: In(["Active", "In Progress"]) as any,
          job_type: "Production" as any
        },
        relations: ["item"],
      });
    } catch (err: any) {
      // If job_type column doesn't exist, get all active/In Progress jobs
      console.warn("[BOMExplosion] job_type column may not exist, getting all active/in-progress jobs:", err.message);
      activeJobs = await jobRepo.find({
        where: { status: In(["Active", "In Progress"]) as any },
        relations: ["item"],
      });
      // Filter in memory if possible
      if (activeJobs.length > 0 && 'job_type' in activeJobs[0]) {
        activeJobs = activeJobs.filter(job => (job as any).job_type === "Production");
      }
    }

    let totalDemand = 0;
    const demandSources: Array<{
      type: "Job" | "SO";
      sourceId: number;
      parentItemId: number;
      parentItemName: string;
      quantity: number;
      dueDate: string | null;
      startDate: string | null;
    }> = [];

    const componentItemForDemand = await itemRepo.findOne({
      where: { id: componentItemId },
    });

    // Calculate demand from Production Jobs
    for (const job of activeJobs) {
      if (!job.item?.itemId) continue;

      const parentItem = await itemRepo.findOne({
        where: { id: job.item.itemId },
      });

      if (!parentItem) continue;

      const bomEntries = await bomRepo.find({
        where: {
          parentItemId: parentItem.id,
          componentItemId: componentItemId,
        },
      });

      if (bomEntries.length === 0) continue;

      for (const bom of bomEntries) {
        const jobQuantity = job.ordered_qty || 0;
        const stockLength = effectiveToolingStockLength(
          bom.toolLength,
          componentItemForDemand?.tooling_length
        );
        const minRegrind = effectiveToolingMinRegrind(
          bom.toolMinRegrindCount,
          componentItemForDemand?.tooling_min_regrind_count
        );
        const componentQty = resolveLineStockDemand({
          inventoryCategory: componentItemForDemand?.inventory_category,
          toolingRegrindable: componentItemForDemand?.tooling_regrindable,
          quantityPerUnit: Number(bom.quantityPerUnit),
          parentQuantity: jobQuantity,
          stockLength,
          minRegrind,
          materialForm: componentItemForDemand?.material_form,
          cutLength: bom.cutLength,
          kerf: bom.kerfAllowance,
          facing: bom.facingAllowance,
          outerDiameter: bom.barOuterDiameter ?? componentItemForDemand?.outer_diameter,
          innerDiameter: bom.barInnerDiameter ?? componentItemForDemand?.inner_diameter,
          barStockLength: componentItemForDemand?.stock_length,
          sectionProfile: bom.sectionProfile ?? componentItemForDemand?.section_profile,
          partLength: bom.partLength ?? bom.cutLength,
          partWidth: bom.partWidth,
          thickness:
            componentItemForDemand?.thickness != null
              ? Number(componentItemForDemand.thickness)
              : null,
          sheetLength:
            componentItemForDemand?.length != null
              ? Number(componentItemForDemand.length)
              : null,
          sheetWidth:
            componentItemForDemand?.width != null
              ? Number(componentItemForDemand.width)
              : null,
          spacing: bom.partSpacing,
          borderMargin: bom.borderMargin,
          blockMode: bom.blockMode,
          cleanupAllowance: bom.cleanupAllowance,
          blockLength:
            componentItemForDemand?.length != null
              ? Number(componentItemForDemand.length)
              : null,
          blockWidth:
            componentItemForDemand?.width != null
              ? Number(componentItemForDemand.width)
              : null,
          blockHeight:
            componentItemForDemand?.height != null
              ? Number(componentItemForDemand.height)
              : null,
          density:
            componentItemForDemand?.material_density != null
              ? Number(componentItemForDemand.material_density)
              : null,
        });
        totalDemand += componentQty;

        demandSources.push({
          type: "Job",
          sourceId: job.id,
          parentItemId: parentItem.id,
          parentItemName: parentItem.itemName,
          quantity: componentQty,
          dueDate: job.due_date,
          startDate: job.due_date, // Use due_date as start date for now
        });
      }
    }

    // Calculate direct demand from Sales Orders (for Buy + Sell items)
    const activeSOItems = await soItemRepo.find({
      where: { itemId: componentItemId },
      relations: ["salesOrder"],
    });

    for (const soItem of activeSOItems) {
      if (!soItem.salesOrder) continue;

      const soStatus = soItem.salesOrder.status;
      if (!["Pending", "In Progress", "Ordered"].includes(soStatus || "")) {
        continue;
      }

      const componentItem = componentItemForDemand || await itemRepo.findOne({
        where: { id: componentItemId },
      });

      if (!componentItem) continue;

      // Only count if item is Buy + Sell (can be sold directly)
      const buySellTypes = ["Buy Sell", "Buy Only", "Buy Lot Tracked"];
      if (buySellTypes.includes(componentItem.item_type || "")) {
        const soQuantity = soItem.quantity || 0;
        totalDemand += soQuantity;

        demandSources.push({
          type: "SO",
          sourceId: soItem.salesOrder.id,
          parentItemId: componentItem.id,
          parentItemName: componentItem.itemName,
          quantity: soQuantity,
          dueDate: soItem.delivery_due_date,
          startDate: soItem.production_due_date,
        });
      }
    }

      return {
        totalDemand,
        demandSources,
      };
    } catch (err: any) {
      console.error(`[BOMExplosion] ERROR calculating demand for component ${componentItemId}:`, err);
      console.error(`[BOMExplosion] Error stack:`, err?.stack);
      // Return empty demand on error to prevent crashing Purchase Planning
      return {
        totalDemand: 0,
        demandSources: [],
      };
    }
  }

  /**
   * Get allocated quantity for a component item
   * Allocated = quantity reserved in active Production Jobs + Draft/Pending POs
   */
  static async getAllocatedQuantity(componentItemId: number): Promise<number> {
    const { PurchaseOrderItem } = await import("../entity/PurchaseOrderItem.js");
    const { PurchaseOrder } = await import("../entity/PurchaseOrder.js");
    const poItemRepo = AppDataSource.getRepository(PurchaseOrderItem);
    const poRepo = AppDataSource.getRepository(PurchaseOrder);

    // Get quantity in Draft/Pending Purchase Orders
    const activePOs = await poRepo.find({
      where: {
        status: In(["Draft", "Pending"]),
      },
    });

    const activePOIds = activePOs.map(po => po.id);
    let allocated = 0;

    if (activePOIds.length > 0) {
      const poItems = await poItemRepo.find({
        where: {
          itemId: componentItemId,
          poId: In(activePOIds),
        },
      });

      allocated = poItems.reduce((sum, poi) => sum + (poi.orderQuantity || 0), 0);
    }

    return allocated;
  }
}
