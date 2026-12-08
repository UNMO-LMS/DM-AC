import { Not, In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { MachineWorkCategory } from "../entity/MachineWorkCategory";
import { Machine } from "../entity/Machine";
import { MachineCostVariable } from "../entity/MachineCostVariable";
import { Routing } from "../entity/Routing";
import { retryUnassignedCategoryOperations } from "./schedulingCategoryBackfillService";

const ELIGIBLE_MACHINE_CATEGORY = "machine";

export type MachineWorkCategoryMachineDto = {
  id: number;
  name: string;
  code: string;
  imageUrl: string | null;
  description: string | null;
  hourlyCost: number;
  status: string;
  isActive: boolean;
  workCategoryId: number | null;
};

export type MachineWorkCategoryDto = {
  id: number;
  name: string;
  machineCount: number;
  routingOperationCount: number;
  machines: MachineWorkCategoryMachineDto[];
};

async function hourlyCostByMachineIds(ids: number[]): Promise<Map<number, number>> {
  const map = new Map<number, number>();
  if (!ids.length) return map;
  const vars = await AppDataSource.getRepository(MachineCostVariable).find({
    where: { machineId: In(ids) },
  });
  for (const id of ids) {
    const total = vars.filter((v) => v.machineId === id).reduce((s, v) => s + Number(v.price || 0), 0);
    map.set(id, Math.round(total * 100) / 100);
  }
  return map;
}

function toMachineDto(m: Machine, hourlyCost: number): MachineWorkCategoryMachineDto {
  return {
    id: m.id,
    name: m.name,
    code: m.code,
    imageUrl: m.imageUrl,
    description: m.description,
    hourlyCost,
    status: m.status,
    isActive: m.isActive,
    workCategoryId: m.workCategoryId,
  };
}

export async function listMachineWorkCategories(): Promise<{
  categories: MachineWorkCategoryDto[];
  unassignedMachines: MachineWorkCategoryMachineDto[];
}> {
  const catRepo = AppDataSource.getRepository(MachineWorkCategory);
  const machineRepo = AppDataSource.getRepository(Machine);
  const routingRepo = AppDataSource.getRepository(Routing);

  const categories = await catRepo.find({ order: { name: "ASC" } });
  const eligibleMachines = await machineRepo.find({
    where: { category: ELIGIBLE_MACHINE_CATEGORY },
    order: { name: "ASC" },
  });

  const hourlyMap = await hourlyCostByMachineIds(eligibleMachines.map((m) => m.id));

  const routingCounts = new Map<number, number>();
  if (categories.length) {
    const counts = await routingRepo
      .createQueryBuilder("r")
      .select("r.machine_work_category_id", "categoryId")
      .addSelect("COUNT(*)", "cnt")
      .where("r.machine_work_category_id IN (:...ids)", { ids: categories.map((c) => c.id) })
      .groupBy("r.machine_work_category_id")
      .getRawMany<{ categoryId: number; cnt: string }>();
    for (const row of counts) {
      routingCounts.set(Number(row.categoryId), Number(row.cnt));
    }
  }

  const categoryDtos: MachineWorkCategoryDto[] = categories.map((cat) => {
    const machines = eligibleMachines
      .filter((m) => m.workCategoryId === cat.id)
      .map((m) => toMachineDto(m, hourlyMap.get(m.id) ?? 0));
    return {
      id: cat.id,
      name: cat.name,
      machineCount: machines.length,
      routingOperationCount: routingCounts.get(cat.id) ?? 0,
      machines,
    };
  });

  const unassignedMachines = eligibleMachines
    .filter((m) => !m.workCategoryId)
    .map((m) => toMachineDto(m, hourlyMap.get(m.id) ?? 0));

  return { categories: categoryDtos, unassignedMachines };
}

export async function createMachineWorkCategory(name: string): Promise<MachineWorkCategoryDto> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Category name is required");
  const repo = AppDataSource.getRepository(MachineWorkCategory);
  const existing = await repo.findOne({ where: { name: trimmed } });
  if (existing) throw new Error("A category with this name already exists");
  const saved = await repo.save(repo.create({ name: trimmed }));
  return {
    id: saved.id,
    name: saved.name,
    machineCount: 0,
    routingOperationCount: 0,
    machines: [],
  };
}

export async function renameMachineWorkCategory(id: number, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Category name is required");
  const repo = AppDataSource.getRepository(MachineWorkCategory);
  const cat = await repo.findOne({ where: { id } });
  if (!cat) throw new Error("Category not found");
  const dupe = await repo.findOne({ where: { name: trimmed } });
  if (dupe && dupe.id !== id) throw new Error("A category with this name already exists");
  cat.name = trimmed;
  await repo.save(cat);
}

export async function deleteMachineWorkCategory(id: number): Promise<void> {
  const routingCount = await AppDataSource.getRepository(Routing).count({
    where: { machineWorkCategoryId: id },
  });
  if (routingCount > 0) {
    throw new Error(
      `Cannot delete this category — ${routingCount} routing operation(s) still use it. Reassign those operations first.`
    );
  }
  const repo = AppDataSource.getRepository(MachineWorkCategory);
  const cat = await repo.findOne({ where: { id } });
  if (!cat) throw new Error("Category not found");
  await AppDataSource.getRepository(Machine).update({ workCategoryId: id }, { workCategoryId: null });
  await repo.remove(cat);
}

export type SetMachineCategoryResult = {
  ok: true;
  warnings: string[];
};

export async function setMachineWorkCategory(
  machineId: number,
  categoryId: number | null
): Promise<SetMachineCategoryResult> {
  const machineRepo = AppDataSource.getRepository(Machine);
  const machine = await machineRepo.findOne({ where: { id: machineId } });
  if (!machine) throw new Error("Machine not found");
  if (machine.category !== ELIGIBLE_MACHINE_CATEGORY) {
    throw new Error("Only shop machines (not process or subcontractor) can join a work category");
  }

  const warnings: string[] = [];
  const previousCategoryId = machine.workCategoryId;

  if (categoryId == null && previousCategoryId) {
    const routingCount = await AppDataSource.getRepository(Routing).count({
      where: { machineWorkCategoryId: previousCategoryId },
    });
    const remainingInCategory = await machineRepo.count({
      where: {
        workCategoryId: previousCategoryId,
        id: Not(machineId),
        category: ELIGIBLE_MACHINE_CATEGORY,
      },
    });
    if (routingCount > 0) {
      warnings.push(
        "Routing operations still reference this work category. Removing a machine does not move jobs already queued on it."
      );
      if (remainingInCategory === 0) {
        warnings.push(
          "This is the last machine in a category that routing still uses. New jobs may stay unassigned until you add another machine."
        );
      }
    }
  }

  if (categoryId != null) {
    const cat = await AppDataSource.getRepository(MachineWorkCategory).findOne({ where: { id: categoryId } });
    if (!cat) throw new Error("Category not found");
  }

  machine.workCategoryId = categoryId;
  await machineRepo.save(machine);

  if (categoryId != null || previousCategoryId) {
    void retryUnassignedCategoryOperations(categoryId ?? previousCategoryId ?? undefined).catch((err) =>
      console.warn("[MachineWorkCategory] category assignment retry failed:", err)
    );
  }

  return { ok: true, warnings };
}

/** Average hourly rate of active eligible machines in a category (for routing snapshot — step 4+). */
export async function averageHourlyRateForCategory(categoryId: number): Promise<number> {
  const machines = await AppDataSource.getRepository(Machine).find({
    where: {
      workCategoryId: categoryId,
      category: ELIGIBLE_MACHINE_CATEGORY,
      isActive: true,
      status: "active",
    },
  });
  if (!machines.length) return 0;
  const hourlyMap = await hourlyCostByMachineIds(machines.map((m) => m.id));
  const rates = machines.map((m) => hourlyMap.get(m.id) ?? 0).filter((r) => r > 0);
  if (!rates.length) return 0;
  return Math.round((rates.reduce((a, b) => a + b, 0) / rates.length) * 100) / 100;
}
