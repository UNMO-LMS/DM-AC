import { AppDataSource } from "../config/data-source";
import { Routing } from "../entity/Routing";
import { Item } from "../entity/Item";
import { resolveHourlyCostForRoutingResource } from "../shared/routingMachineAssignment";
import {
  RoutingSequenceTemplate,
  RoutingSequenceTemplateStep,
} from "../entity/RoutingSequenceTemplate";
import { isItemLike } from "../constants/inventoryCategories";

function normalizeStep(raw: Record<string, unknown>, sequence: number): RoutingSequenceTemplateStep {
  return {
    operationName: String(raw.operationName || raw.name || `Operation ${sequence}`).trim(),
    operationSequence: sequence,
    workCenterId: raw.workCenterId != null ? Number(raw.workCenterId) : null,
    machineType: raw.machineType != null ? String(raw.machineType) : null,
    machineWorkCategoryId:
      raw.machineWorkCategoryId != null && raw.machineWorkCategoryId !== ""
        ? Number(raw.machineWorkCategoryId)
        : raw.machine_work_category_id != null && raw.machine_work_category_id !== ""
          ? Number(raw.machine_work_category_id)
          : null,
    setupTimeMinutes: Number(raw.setupTimeMinutes ?? raw.setupTime ?? 0) || 0,
    runtimePerUnitMinutes: Number(raw.runtimePerUnitMinutes ?? raw.runTime ?? 0) || 0,
    firstOffRequired: Boolean(raw.firstOffRequired),
    firstOffDurationMinutes: Number(raw.firstOffDurationMinutes ?? 0) || 0,
    firstOffCost: Number(raw.firstOffCost ?? 0) || 0,
    notes: raw.notes != null ? String(raw.notes) : null,
    imageUrl: raw.imageUrl != null ? String(raw.imageUrl) : null,
    isSubcontracted: Boolean(raw.isSubcontracted),
    vendorId: raw.vendorId != null ? Number(raw.vendorId) : null,
    expectedLeadTimeDays:
      raw.expectedLeadTimeDays != null ? Number(raw.expectedLeadTimeDays) : null,
  };
}

export function routingRowToTemplateStep(
  row: Routing,
  sequence: number
): RoutingSequenceTemplateStep {
  return normalizeStep(row as unknown as Record<string, unknown>, sequence);
}

async function resolveStepHourlyCost(step: RoutingSequenceTemplateStep): Promise<number | null> {
  return resolveHourlyCostForRoutingResource({
    workCenterId: step.workCenterId ?? null,
    machineType: step.machineType ?? null,
    machineWorkCategoryId: step.machineWorkCategoryId ?? null,
    isSubcontracted: step.isSubcontracted,
  });
}

async function assertMakeItem(itemId: number): Promise<Item> {
  const itemRepo = AppDataSource.getRepository(Item);
  const item = await itemRepo.findOne({ where: { id: itemId } });
  if (!item) throw new Error("Item not found");
  if (!isItemLike(item)) {
    throw new Error("Routing templates can only be applied to Make items or Assemblies Component");
  }
  return item;
}

export function serializeTemplate(template: RoutingSequenceTemplate) {
  const steps = Array.isArray(template.steps) ? template.steps : [];
  return {
    id: template.id,
    name: template.name,
    description: template.description,
    routingNotes: template.routingNotes,
    steps,
    stepCount: steps.length,
    sourceItemId: template.sourceItemId,
    createdBy: template.createdBy,
    createdAt: template.createdAt,
    updatedAt: template.updatedAt,
  };
}

export const routingTemplateService = {
  async list() {
    const repo = AppDataSource.getRepository(RoutingSequenceTemplate);
    const rows = await repo.find({ order: { name: "ASC" } });
    return rows.map(serializeTemplate);
  },

  async getById(id: number) {
    const repo = AppDataSource.getRepository(RoutingSequenceTemplate);
    const row = await repo.findOne({ where: { id } });
    if (!row) throw new Error("Routing template not found");
    return serializeTemplate(row);
  },

  async create(input: {
    name: string;
    description?: string | null;
    routingNotes?: string | null;
    steps: RoutingSequenceTemplateStep[];
    sourceItemId?: number | null;
    createdBy?: number | null;
  }) {
    const name = String(input.name || "").trim();
    if (!name) throw new Error("Template name is required");
    const steps = (input.steps || []).map((s, i) => normalizeStep(s as unknown as Record<string, unknown>, i + 1));
    if (steps.length === 0) throw new Error("At least one routing step is required");

    const repo = AppDataSource.getRepository(RoutingSequenceTemplate);

    // Duplicate name check (case-insensitive)
    const existing = await repo
      .createQueryBuilder("t")
      .where("LOWER(TRIM(t.name)) = :name", { name: name.toLowerCase() })
      .getOne();
    if (existing) {
      throw Object.assign(
        new Error(`A routing template named "${existing.name}" already exists. Please choose a different name.`),
        { statusCode: 409 }
      );
    }

    const template = repo.create({
      name,
      description: input.description?.trim() || null,
      routingNotes: input.routingNotes?.trim() || null,
      steps,
      sourceItemId: input.sourceItemId ?? null,
      createdBy: input.createdBy ?? null,
    });
    await repo.save(template);
    return serializeTemplate(template);
  },

  async saveFromItem(
    itemId: number,
    input: { name: string; description?: string; includeRoutingNotes?: boolean; createdBy?: number | null }
  ) {
    await assertMakeItem(itemId);
    const routingRepo = AppDataSource.getRepository(Routing);
    const routings = await routingRepo.find({
      where: { itemId },
      order: { operationSequence: "ASC" },
    });
    if (routings.length === 0) {
      throw new Error("This item has no routing operations to save as a template");
    }

    const itemRepo = AppDataSource.getRepository(Item);
    const item = await itemRepo.findOne({ where: { id: itemId } });

    const steps = routings.map((r, i) => routingRowToTemplateStep(r, i + 1));
    return this.create({
      name: input.name,
      description: input.description,
      routingNotes: input.includeRoutingNotes ? item?.routing_notes || null : null,
      steps,
      sourceItemId: itemId,
      createdBy: input.createdBy ?? null,
    });
  },

  async applyToItem(
    templateId: number,
    itemId: number,
    mode: "replace" | "append" = "replace",
    options?: { applyRoutingNotes?: boolean }
  ) {
    await assertMakeItem(itemId);
    const templateRepo = AppDataSource.getRepository(RoutingSequenceTemplate);
    const template = await templateRepo.findOne({ where: { id: templateId } });
    if (!template) throw new Error("Routing template not found");

    const routingRepo = AppDataSource.getRepository(Routing);
    const existing = await routingRepo.find({
      where: { itemId },
      order: { operationSequence: "ASC" },
    });

    if (mode === "replace" && existing.length > 0) {
      await routingRepo.delete({ itemId });
    }

    const startSequence =
      mode === "append"
        ? existing.reduce((max, r) => Math.max(max, r.operationSequence), 0)
        : 0;

    const steps = (template.steps || []).map((s, i) =>
      normalizeStep(s as unknown as Record<string, unknown>, startSequence + i + 1)
    );

    const created: Routing[] = [];
    for (const step of steps) {
      const hourlyCostPerHour = await resolveStepHourlyCost(step);
      const useCategory =
        step.machineWorkCategoryId != null && Number(step.machineWorkCategoryId) > 0;
      const routing = routingRepo.create({
        itemId,
        operationName: step.operationName,
        operationSequence: step.operationSequence,
        workCenterId: useCategory ? null : step.workCenterId ?? null,
        machineType: useCategory ? null : step.machineType ?? null,
        machineWorkCategoryId: useCategory ? Number(step.machineWorkCategoryId) : null,
        setupTimeMinutes: step.setupTimeMinutes,
        runtimePerUnitMinutes: step.runtimePerUnitMinutes,
        firstOffRequired: Boolean(step.firstOffRequired),
        firstOffDurationMinutes: Number(step.firstOffDurationMinutes || 0),
        firstOffCost: Number(step.firstOffCost || 0),
        notes: step.notes ?? null,
        imageUrl: step.imageUrl ?? null,
        isSubcontracted: Boolean(step.isSubcontracted),
        vendorId: step.vendorId ?? null,
        expectedLeadTimeDays: step.expectedLeadTimeDays ?? null,
        hourlyCostPerHour,
        assignedMachinistId: null,
        assignedMachinistName: null,
      });
      created.push(await routingRepo.save(routing));
    }

    if (options?.applyRoutingNotes && template.routingNotes) {
      const itemRepo = AppDataSource.getRepository(Item);
      await itemRepo.update(itemId, { routing_notes: template.routingNotes });
    }

    return {
      appliedSteps: created.length,
      routing: created,
      routingNotesApplied: Boolean(options?.applyRoutingNotes && template.routingNotes),
    };
  },

  async delete(id: number) {
    const repo = AppDataSource.getRepository(RoutingSequenceTemplate);
    const row = await repo.findOne({ where: { id } });
    if (!row) throw new Error("Routing template not found");
    await repo.remove(row);
  },
};
