import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { BOM } from "../entity/BOM";
import { Routing } from "../entity/Routing";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { Item } from "../entity/Item";
import { ItemVendor } from "../entity/ItemVendor";
import { EntityManager } from "typeorm";
import { enrichCatalogDisplayNames } from "../utils/catalogItemDisplayNames";

export interface BOMSnapshotItem {
  componentItemId: number;
  componentItemName: string;
  componentItemCode?: string | null;
  quantityPerUnit: number;
  unitOfMeasure?: string | null;
  unitPrice?: number | null;
  includeCostInBom?: boolean;
  notes?: string | null;
  rawMaterialGradeSpec?: string | null;
  rawShelfLifeDays?: number | null;
  rawHazardousFlag?: boolean | null;
  rawStorageTemperature?: string | null;
  /** Tooling fields frozen at job create for rod-demand conversion */
  inventoryCategory?: string | null;
  toolingRegrindable?: boolean | null;
  toolDiameter?: number | null;
  toolLength?: number | null;
  toolRadius?: number | null;
  toolMinRegrindCount?: number | null;
  materialForm?: string | null;
  outerDiameter?: number | null;
  innerDiameter?: number | null;
  stockLength?: number | null;
  materialGrade?: string | null;
  materialDensity?: number | null;
  cutLength?: number | null;
  kerfAllowance?: number | null;
  facingAllowance?: number | null;
  barOuterDiameter?: number | null;
  barInnerDiameter?: number | null;
  sectionProfile?: number | null;
  calculatedGrossLength?: number | null;
  calculatedGrossWidth?: number | null;
  calculatedGrossHeight?: number | null;
  calculatedWeightKg?: number | null;
  thickness?: number | null;
  sheetWidth?: number | null;
  sheetLength?: number | null;
  partLength?: number | null;
  partWidth?: number | null;
  partSpacing?: number | null;
  borderMargin?: number | null;
  calculatedGrossArea?: number | null;
  calculatedNestingYield?: number | null;
  height?: number | null;
  cleanupAllowance?: number | null;
  blockMode?: string | null;
}

export interface RoutingSnapshotItem {
  id?: number;
  operationName: string;
  operationSequence: number;
  workCenterId?: number | null;
  machineType?: string | null;
  machineWorkCategoryId?: number | null;
  machineWorkCategoryName?: string | null;
  setupTimeMinutes: number;
  runtimePerUnitMinutes: number;
  firstOffRequired: boolean;
  firstOffDurationMinutes: number;
  firstOffCost: number;
  hourlyCostPerHour?: number | null;
  notes?: string | null;
  imageUrl?: string | null;
  isSubcontracted?: boolean;
  vendorId?: number | null;
  expectedLeadTimeDays?: number | null;
  assignedMachinistId?: number | null;
  assignedMachinistName?: string | null;
}

export class JobSnapshotService {
  /**
   * Validate that both BOM components and Routing operations exist before creating a job
   */
  static async validateBOMAndRoutingForJobCreation(
    catalogItemId: number | null,
    isSubcontracted = false,
    isFreeIssue = false,
    isReservedStock = false,
    manager?: EntityManager
  ): Promise<{ ok: boolean; message?: string; missingStep?: "bom" | "routing" }> {
    // 100% finished goods stock reservation doesn't require manufacturing BOM/Routing
    if (isReservedStock) {
      return { ok: true };
    }

    if (!catalogItemId) {
      return {
        ok: false,
        message: "Cannot create job: Item must be linked to a master catalog item first.",
      };
    }

    const bomRepo = manager ? manager.getRepository(BOM) : AppDataSource.getRepository(BOM);
    const routingRepo = manager ? manager.getRepository(Routing) : AppDataSource.getRepository(Routing);

    // BOM check: not required for Free Issue or fully subcontracted lines (vendor builds the part).
    if (!isFreeIssue && !isSubcontracted) {
      const bomCount = await bomRepo.count({ where: { parentItemId: catalogItemId } });
      if (bomCount === 0) {
        return {
          ok: false,
          missingStep: "bom",
          message: "Cannot create job: BOM components must be defined for this item before a job can be created.",
        };
      }
    }

    // Routing check: required for all internal manufacturing items (unless fully subcontracted externally)
    if (!isSubcontracted) {
      const routingRows = await routingRepo.find({
        where: { itemId: catalogItemId },
        order: { operationSequence: "ASC" },
      });
      if (routingRows.length === 0) {
        return {
          ok: false,
          missingStep: "routing",
          message: "Cannot create job: Routing operations must be defined for this item before a job can be created.",
        };
      }
      const { RoutingService } = await import("./routingService");
      const routingComplete = RoutingService.validateAllInHouseRoutingComplete(routingRows);
      if (!routingComplete.valid) {
        return {
          ok: false,
          missingStep: "routing",
          message:
            routingComplete.errors[0] ||
            "Cannot create job: Each routing step needs a machine/process, setup time, and runtime.",
        };
      }
    }

    return { ok: true };
  }

  /**
   * Validate BOM and Routing when moving job to "In Progress" or allocating resources
   */
  static async validateForInProgress(
    job: SalesOrderItemJob,
    catalogItemId?: number | null
  ): Promise<{ ok: boolean; message?: string }> {
    if (job.sourceType === "reserved" || job.status === "Completed") {
      return { ok: true };
    }

    const effectiveCatalogId = catalogItemId || job.catalogItemId || job.item?.itemId || null;
    const isFreeIssue = !!job.item?.free_issue || job.sourceType === "free_issue";
    const isSubcontracted = !!job.is_fully_subcontracted || job.sourceType === "subcontract_full";

    // 1. Check BOM in snapshot or live table (skip for Free Issue and subcontract jobs).
    if (!isFreeIssue && !isSubcontracted) {
      let bomCount = 0;
      if (Array.isArray(job.bomSnapshot)) {
        bomCount = job.bomSnapshot.length;
      } else if (effectiveCatalogId) {
        bomCount = await AppDataSource.getRepository(BOM).count({
          where: { parentItemId: effectiveCatalogId },
        });
      }

      if (bomCount === 0) {
        return {
          ok: false,
          message: "Cannot move job to In Progress: BOM components must be created/defined first.",
        };
      }
    }

    // 2. Check Routing in snapshot or live table
    if (!isSubcontracted) {
      let routingRows: Routing[] = [];
      if (Array.isArray(job.routingSnapshot) && job.routingSnapshot.length > 0) {
        routingRows = job.routingSnapshot as Routing[];
      } else if (effectiveCatalogId) {
        routingRows = await AppDataSource.getRepository(Routing).find({
          where: { itemId: effectiveCatalogId },
          order: { operationSequence: "ASC" },
        });
      }

      if (routingRows.length === 0) {
        return {
          ok: false,
          message: "Cannot move job to In Progress: Routing operations must be created/defined first.",
        };
      }

      const { RoutingService } = await import("./routingService");
      const routingComplete = RoutingService.validateAllInHouseRoutingComplete(routingRows);
      if (!routingComplete.valid) {
        return {
          ok: false,
          message:
            routingComplete.errors[0] ||
            "Cannot move job to In Progress: Complete machine/process, setup, and runtime on every routing step.",
        };
      }
    }

    return { ok: true };
  }

  /**
   * Capture a snapshot of BOM components for an item
   */
  static async captureBOMSnapshot(
    catalogItemId: number,
    manager?: EntityManager
  ): Promise<BOMSnapshotItem[]> {
    const bomRepo = manager ? manager.getRepository(BOM) : AppDataSource.getRepository(BOM);
    const itemVendorRepo = manager
      ? manager.getRepository(ItemVendor)
      : AppDataSource.getRepository(ItemVendor);
    const entries = await bomRepo.find({
      where: { parentItemId: catalogItemId },
      relations: ["componentItem"],
    });

    const componentIds = entries.map((b) => b.componentItemId);
    const primaryVendors =
      componentIds.length > 0
        ? await itemVendorRepo.find({
            where: { itemId: In(componentIds), isPrimary: true },
          })
        : [];
    const primaryVendorMap = new Map(primaryVendors.map((pv) => [pv.itemId, pv]));

    const itemRepo = manager ? manager.getRepository(Item) : AppDataSource.getRepository(Item);
    const componentRows = entries.map((b) => b.componentItem).filter((row): row is Item => row != null);
    const catalogDisplayNameByItemId = await enrichCatalogDisplayNames(itemRepo, componentRows);

    return entries.map((b) => {
      const comp = b.componentItem;
      const primaryVendor = primaryVendorMap.get(b.componentItemId);
      const catalogPrice = primaryVendor
        ? Number(primaryVendor.unitPrice)
        : Number(comp?.default_unit_price ?? comp?.perUnitPrice ?? 0);
      const resolvedPrice = b.unitPrice != null ? Number(b.unitPrice) : catalogPrice;

      const toolDiameter =
        b.toolDiameter != null ? Number(b.toolDiameter) : (comp?.tooling_diameter != null ? Number(comp.tooling_diameter) : null);
      const toolLength =
        b.toolLength != null ? Number(b.toolLength) : (comp?.tooling_length != null ? Number(comp.tooling_length) : null);
      const toolRadius =
        b.toolRadius != null ? Number(b.toolRadius) : (comp?.tooling_radius != null ? Number(comp.tooling_radius) : null);
      const toolMinRegrindCount =
        b.toolMinRegrindCount != null
          ? Number(b.toolMinRegrindCount)
          : (comp?.tooling_min_regrind_count != null ? Number(comp.tooling_min_regrind_count) : null);

      return {
        componentItemId: b.componentItemId,
        componentItemName:
          catalogDisplayNameByItemId.get(b.componentItemId) ||
          comp?.itemName ||
          `Component #${b.componentItemId}`,
        componentItemCode: comp?.itemId || null,
        quantityPerUnit: Number(b.quantityPerUnit || 1),
        unitOfMeasure: b.unitOfMeasure || comp?.unit_of_measure || null,
        unitPrice: resolvedPrice,
        includeCostInBom: b.includeCostInBom !== false,
        notes: b.notes || null,
        rawMaterialGradeSpec: b.rawMaterialGradeSpec || null,
        rawShelfLifeDays: b.rawShelfLifeDays || null,
        rawHazardousFlag: b.rawHazardousFlag || null,
        rawStorageTemperature: b.rawStorageTemperature || null,
        inventoryCategory: comp?.inventory_category || null,
        materialForm: comp?.material_form || null,
        toolingRegrindable: !!comp?.tooling_regrindable,
        toolDiameter,
        toolLength,
        toolRadius,
        toolMinRegrindCount,
        outerDiameter: comp?.outer_diameter != null ? Number(comp.outer_diameter) : null,
        innerDiameter: comp?.inner_diameter != null ? Number(comp.inner_diameter) : null,
        stockLength: comp?.stock_length != null ? Number(comp.stock_length) : null,
        materialGrade: comp?.material_grade || null,
        materialDensity: comp?.material_density != null ? Number(comp.material_density) : null,
        cutLength: b.cutLength != null ? Number(b.cutLength) : null,
        kerfAllowance: b.kerfAllowance != null ? Number(b.kerfAllowance) : null,
        facingAllowance: b.facingAllowance != null ? Number(b.facingAllowance) : null,
        barOuterDiameter: b.barOuterDiameter != null ? Number(b.barOuterDiameter) : null,
        barInnerDiameter: b.barInnerDiameter != null ? Number(b.barInnerDiameter) : null,
        sectionProfile:
          b.sectionProfile != null
            ? Number(b.sectionProfile)
            : comp?.section_profile != null
            ? Number(comp.section_profile)
            : null,
        calculatedGrossLength: b.calculatedGrossLength != null ? Number(b.calculatedGrossLength) : null,
        calculatedWeightKg: b.calculatedWeightKg != null ? Number(b.calculatedWeightKg) : null,
        thickness: comp?.thickness != null ? Number(comp.thickness) : null,
        sheetWidth: comp?.width != null ? Number(comp.width) : null,
        sheetLength: comp?.length != null ? Number(comp.length) : null,
        partLength: b.partLength != null ? Number(b.partLength) : null,
        partWidth: b.partWidth != null ? Number(b.partWidth) : null,
        partSpacing: b.partSpacing != null ? Number(b.partSpacing) : null,
        borderMargin: b.borderMargin != null ? Number(b.borderMargin) : null,
        calculatedGrossArea: b.calculatedGrossArea != null ? Number(b.calculatedGrossArea) : null,
        calculatedNestingYield: b.calculatedNestingYield != null ? Number(b.calculatedNestingYield) : null,
        // Block / billet freeze
        height: comp?.height != null ? Number(comp.height) : null,
        cleanupAllowance: b.cleanupAllowance != null ? Number(b.cleanupAllowance) : null,
        blockMode: b.blockMode || null,
        calculatedGrossWidth: b.calculatedGrossWidth != null ? Number(b.calculatedGrossWidth) : null,
        calculatedGrossHeight: b.calculatedGrossHeight != null ? Number(b.calculatedGrossHeight) : null,
      };
    });
  }

  /**
   * Capture a snapshot of Routing operations for an item
   */
  static async captureRoutingSnapshot(
    catalogItemId: number,
    manager?: EntityManager
  ): Promise<RoutingSnapshotItem[]> {
    const routingRepo = manager ? manager.getRepository(Routing) : AppDataSource.getRepository(Routing);
    const entries = await routingRepo.find({
      where: { itemId: catalogItemId },
      order: { operationSequence: "ASC" },
    });

    return entries.map((r) => ({
      id: r.id,
      operationName: r.operationName,
      operationSequence: r.operationSequence,
      workCenterId: r.workCenterId || null,
      machineType: r.machineType || null,
      machineWorkCategoryId: r.machineWorkCategoryId ?? null,
      setupTimeMinutes: Number(r.setupTimeMinutes || 0),
      runtimePerUnitMinutes: Number(r.runtimePerUnitMinutes || 0),
      firstOffRequired: Boolean(r.firstOffRequired),
      firstOffDurationMinutes: Number(r.firstOffDurationMinutes || 0),
      firstOffCost: Number(r.firstOffCost || 0),
      hourlyCostPerHour: r.hourlyCostPerHour != null ? Number(r.hourlyCostPerHour) : null,
      notes: r.notes || null,
      imageUrl: r.imageUrl || null,
      isSubcontracted: Boolean(r.isSubcontracted),
      vendorId: r.vendorId || null,
      expectedLeadTimeDays: r.expectedLeadTimeDays || null,
      assignedMachinistId: r.assignedMachinistId || null,
      assignedMachinistName: r.assignedMachinistName || null,
    }));
  }

  /**
   * Snapshot both BOM and Routing onto a job instance
   */
  static async snapshotJobBOMAndRouting(
    job: SalesOrderItemJob,
    catalogItemId: number | null,
    manager?: EntityManager
  ): Promise<void> {
    if (!catalogItemId) return;

    if (!job.bomSnapshot || job.bomSnapshot.length === 0) {
      try {
        const bomSnap = await this.captureBOMSnapshot(catalogItemId, manager);
        if (bomSnap.length > 0) {
          job.bomSnapshot = bomSnap;
        }
      } catch (err) {
        console.warn(`[JobSnapshot] Failed to capture BOM snapshot for job ${job.id}:`, err);
      }
    }

    if (!job.routingSnapshot || job.routingSnapshot.length === 0) {
      try {
        const routingSnap = await this.captureRoutingSnapshot(catalogItemId, manager);
        if (routingSnap.length > 0) {
          job.routingSnapshot = routingSnap;
        }
      } catch (err) {
        console.warn(`[JobSnapshot] Failed to capture Routing snapshot for job ${job.id}:`, err);
      }
    }
  }
}
