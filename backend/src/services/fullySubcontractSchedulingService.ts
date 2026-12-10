import { EntityManager } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { Machine } from "../entity/Machine";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { Vendor } from "../entity/Vendor";
import { subcontractSchedulingFromPo } from "../utils/schedulingBoardFilters";

const AWAITING_PO_MACHINE_CODE = "SUB-AWAITING-PO";

export async function ensureSubcontractorMachineForVendor(
  manager: EntityManager,
  vendorId: number
): Promise<Machine | null> {
  const vendorRepo = manager.getRepository(Vendor);
  const machineRepo = manager.getRepository(Machine);

  const vendor = await vendorRepo.findOne({ where: { id: vendorId } });
  const vendorName = (vendor?.vendorName || "").trim() || `Subcontractor ${vendorId}`;

  const existing = await machineRepo.findOne({
    where: { name: vendorName, category: "subcontractor" } as any,
  });
  if (existing) {
    const pic = vendor?.profilePicture || null;
    if (pic && existing.imageUrl !== pic) {
      existing.imageUrl = pic;
      return machineRepo.save(existing);
    }
    return existing;
  }

  let code = `SUB-${vendorId}`;
  let suffix = 1;
  while (await machineRepo.findOne({ where: { code } })) {
    code = `SUB-${vendorId}-${suffix++}`;
  }

  const machine = machineRepo.create({
    name: vendorName,
    code,
    machineType: "Subcontractor",
    status: "active",
    category: "subcontractor",
    setupTimeMinutes: 0,
    isActive: true,
    imageUrl: vendor?.profilePicture || null,
  });

  return machineRepo.save(machine);
}

async function ensureAwaitingPoSubcontractMachine(manager: EntityManager): Promise<Machine> {
  const machineRepo = manager.getRepository(Machine);
  const existing = await machineRepo.findOne({
    where: { code: AWAITING_PO_MACHINE_CODE } as any,
  });
  if (existing) return existing;

  return machineRepo.save(
    machineRepo.create({
      name: "Subcontract — awaiting PO",
      code: AWAITING_PO_MACHINE_CODE,
      machineType: "Subcontractor",
      status: "active",
      category: "subcontractor",
      setupTimeMinutes: 0,
      isActive: true,
    })
  );
}

function isFullySubcontractJob(job: SalesOrderItemJob): boolean {
  return !!job.is_fully_subcontracted || job.sourceType === "subcontract_full";
}

/** Placeholder scheduling card as soon as a full-subcon production job exists (before PO). */
export async function ensureFullySubcontractSchedulingForJob(
  manager: EntityManager,
  jobId: number
): Promise<JobScheduleAssignment | null> {
  const jobRepo = manager.getRepository(SalesOrderItemJob);
  const job = await jobRepo.findOne({
    where: { id: jobId },
    relations: ["item"],
  });
  if (!job || !isFullySubcontractJob(job)) return null;

  const assignmentRepo = manager.getRepository(JobScheduleAssignment);
  const assignedQty = Number(job.item?.quantity || job.ordered_qty || 0);
  const vendorId = job.vendor_id ? Number(job.vendor_id) : null;
  const machine = vendorId
    ? await ensureSubcontractorMachineForVendor(manager, vendorId)
    : await ensureAwaitingPoSubcontractMachine(manager);
  if (!machine) return null;

  let assignment = await assignmentRepo.findOne({
    where: { job: { id: job.id } as any },
    relations: ["machine", "job"],
  });

  if (assignment) {
    if (assignment.schedulingStatus === "completed" || assignment.schedulingStatus === "cancelled") {
      return assignment;
    }
    assignment.machine = machine;
    assignment.assignedQuantity = assignedQty;
    return assignmentRepo.save(assignment);
  }

  assignment = assignmentRepo.create({
    job,
    machine,
    assignedQuantity: assignedQty,
    schedulingStatus: "pending",
  });
  return assignmentRepo.save(assignment);
}

async function findLinkedSubcontractPo(
  manager: EntityManager,
  jobId: number
): Promise<PurchaseOrder | null> {
  const poRepo = manager.getRepository(PurchaseOrder);
  return poRepo.findOne({
    where: { salesOrderItemJobId: jobId } as any,
    order: { id: "DESC" },
  });
}

/** Align assignment scheduling_status with PO lifecycle (pending → running → completed). */
export async function syncSubcontractAssignmentStatusFromLinkedPo(
  manager: EntityManager,
  jobId: number
): Promise<JobScheduleAssignment | null> {
  const assignmentRepo = manager.getRepository(JobScheduleAssignment);
  let assignment = await assignmentRepo.findOne({
    where: { job: { id: jobId } as any },
    relations: ["job", "machine"],
  });
  if (!assignment) {
    assignment = await ensureFullySubcontractSchedulingForJob(manager, jobId);
  }
  if (!assignment?.job || !isFullySubcontractJob(assignment.job)) return assignment;

  if (assignment.schedulingStatus === "cancelled") return assignment;

  const po = await findLinkedSubcontractPo(manager, jobId);
  const { schedulingStatus, displayStatus } = subcontractSchedulingFromPo(po);

  assignment.schedulingStatus = schedulingStatus;

  if (schedulingStatus === "running") {
    assignment.actualStartTime = assignment.actualStartTime || new Date();
    assignment.actualOperationStartTime = assignment.actualOperationStartTime || new Date();
  } else if (schedulingStatus === "pending") {
    assignment.actualOperationStartTime = null;
  } else if (schedulingStatus === "completed") {
    assignment.actualEndTime = assignment.actualEndTime || new Date();
    assignment.completedAt = assignment.completedAt || new Date();
  }

  await assignmentRepo.save(assignment);

  if (schedulingStatus === "completed") {
    const { isFinishedGoodsReservedForSalesOrder } = await import("./jobFinishedGoodsReservation");
    const isReserved = isFinishedGoodsReservedForSalesOrder(assignment.job);
    const targetStatus = isReserved ? "Completed" : "Waiting for reserve";
    if (assignment.job.status !== targetStatus && assignment.job.status !== "Completed") {
      assignment.job.status = targetStatus;
      await manager.getRepository(SalesOrderItemJob).save(assignment.job);
    }
  } else if (assignment.job.status !== "Completed" && assignment.job.status !== "Waiting for reserve" && schedulingStatus === "running") {
    assignment.job.status = "In Progress";
    if (assignment.machine?.name) {
      assignment.job.required_machine_type = assignment.machine.name;
    }
    await manager.getRepository(SalesOrderItemJob).save(assignment.job);
  } else if (schedulingStatus === "pending" && (assignment.job.status === "In Progress" || assignment.job.status === "Waiting for reserve")) {
    assignment.job.status = "Subcontracted Work";
    await manager.getRepository(SalesOrderItemJob).save(assignment.job);
  }

  void displayStatus;
  return assignment;
}

/** When a subcontract PO is saved, attach vendor machine and mark in progress on the board. */
export async function ensureFullySubcontractAssignmentFromPo(
  manager: EntityManager,
  po: PurchaseOrder
): Promise<JobScheduleAssignment | null> {
  if (!po.salesOrderItemJobId) return null;

  const jobId = Number(po.salesOrderItemJobId);
  await ensureFullySubcontractSchedulingForJob(manager, jobId);

  if (!po.vendorId) return null;

  const jobRepo = manager.getRepository(SalesOrderItemJob);
  const assignmentRepo = manager.getRepository(JobScheduleAssignment);

  const job = await jobRepo.findOne({
    where: { id: jobId },
    relations: ["item"],
  });
  if (!job || !isFullySubcontractJob(job)) return null;

  const machine = await ensureSubcontractorMachineForVendor(manager, Number(po.vendorId));
  if (!machine) return null;

  const assignedQty = Number(job.item?.quantity || job.ordered_qty || 0);

  let assignment = await assignmentRepo.findOne({
    where: { job: { id: job.id } as any },
    relations: ["machine", "job"],
  });

  if (assignment) {
    assignment.machine = machine;
    assignment.assignedQuantity = assignedQty;
    assignment = await assignmentRepo.save(assignment);
  } else {
    assignment = await assignmentRepo.save(
      assignmentRepo.create({
        job,
        machine,
        assignedQuantity: assignedQty,
        schedulingStatus: "pending",
      })
    );
  }

  await syncSubcontractAssignmentStatusFromLinkedPo(manager, jobId);

  po.jobScheduleAssignmentId = assignment!.id;
  await manager.getRepository(PurchaseOrder).save(po);
  return assignment;
}

/** Ensure every active full-subcon parent job has a subcontract scheduling card. */
export async function syncAllFullySubcontractSchedulingCards(): Promise<number> {
  const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
  const jobs = await jobRepo
    .createQueryBuilder("job")
    .leftJoinAndSelect("job.item", "item")
    .where("job.parentJobId IS NULL")
    .andWhere("(job.is_fully_subcontracted = :sub OR job.sourceType = :st)", {
      sub: true,
      st: "subcontract_full",
    })
    .getMany();

  let synced = 0;
  await AppDataSource.transaction(async (manager) => {
    for (const job of jobs) {
      if (job.job_type === "Scheduling" && String(job.job_notes || "").includes("Operation:")) {
        continue;
      }
      const st = String(job.status || "").toLowerCase();
      if (st.includes("cancel")) continue;
      const created = await ensureFullySubcontractSchedulingForJob(manager, job.id);
      if (created) synced += 1;
      await syncSubcontractAssignmentStatusFromLinkedPo(manager, job.id);
    }
  });
  return synced;
}
