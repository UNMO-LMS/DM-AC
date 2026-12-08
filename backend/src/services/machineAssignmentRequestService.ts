import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { Machine } from "../entity/Machine";
import { UserMachine } from "../entity/UserMachine";
import { User } from "../entity/User";
import {
  MachineAssignmentRequest,
  MachineAssignmentApprovalStatus,
} from "../entity/MachineAssignmentRequest";
import { resolveLeaveApproval } from "./leaveRequestService";
import { notifyUser, TeamOpsService } from "./teamOpsService";

function normalizeMachineIds(input: { machineId?: unknown; machineIds?: unknown }): number[] {
  const ids: number[] = [];
  if (Array.isArray(input.machineIds)) {
    for (const raw of input.machineIds) {
      const n = Number(raw);
      if (Number.isFinite(n) && n > 0) ids.push(n);
    }
  }
  if (input.machineId != null && input.machineId !== "") {
    const n = Number(input.machineId);
    if (Number.isFinite(n) && n > 0) ids.push(n);
  }
  return [...new Set(ids)];
}

export async function getPendingMachineIdsForUser(userId: number): Promise<number[]> {
  try {
    const rows = await AppDataSource.getRepository(MachineAssignmentRequest).find({
      where: { userId, approvalStatus: "pending" },
      select: ["id", "machineIds"],
    });
    const ids = new Set<number>();
    for (const row of rows) {
      let list: unknown = row.machineIds;
      if (typeof list === "string") {
        try {
          list = JSON.parse(list);
        } catch {
          list = [];
        }
      }
      if (!Array.isArray(list)) continue;
      for (const mid of list) {
        const n = Number(mid);
        if (Number.isFinite(n) && n > 0) ids.add(n);
      }
    }
    return [...ids];
  } catch (err) {
    // Table may not exist yet on an environment that hasn't migrated
    console.warn("[MachineAssignment] getPendingMachineIdsForUser failed:", err);
    return [];
  }
}

async function assignMachinesToUser(userId: number, machines: Machine[]) {
  const umRepo = AppDataSource.getRepository(UserMachine);
  for (const machine of machines) {
    const existing = await umRepo.findOne({
      where: { user: { id: userId }, machine: { id: machine.id } },
    });
    if (existing) continue;
    await umRepo.save(umRepo.create({ user: { id: userId }, machine: { id: machine.id } }));
  }
}

/**
 * Machinist requests one or more shop-floor machines/processes.
 * Routes to line manager when leave-style approval rules require it;
 * otherwise assigns immediately.
 */
export async function requestMachineAssignments(opts: {
  actorId: number;
  actorRole: string;
  machineId?: unknown;
  machineIds?: unknown;
}): Promise<{
  pending: boolean;
  message: string;
  request?: MachineAssignmentRequest;
  machines: Array<{ id: number; name: string; code: string; machineType: string; category: string }>;
}> {
  const machineIds = normalizeMachineIds(opts);
  if (machineIds.length === 0) {
    throw Object.assign(new Error("machineId or machineIds is required"), { status: 400 });
  }

  const user = await AppDataSource.getRepository(User).findOne({
    where: { id: opts.actorId },
    select: ["id", "fullName", "role", "managerId"],
  });
  if (!user) {
    throw Object.assign(new Error("Unauthorized"), { status: 401 });
  }

  const machineRepo = AppDataSource.getRepository(Machine);
  const machines = await machineRepo.find({
    where: { id: In(machineIds) },
  });
  if (machines.length !== machineIds.length) {
    throw Object.assign(new Error("One or more machines were not found"), { status: 404 });
  }

  for (const machine of machines) {
    if (machine.category !== "machine" && machine.category !== "process") {
      throw Object.assign(new Error("Only shop-floor machines and processes can be added"), {
        status: 400,
      });
    }
    const status = String(machine.status || "").toLowerCase();
    if (status === "retired") {
      throw Object.assign(new Error(`"${machine.name}" is retired and cannot be requested`), {
        status: 400,
      });
    }
    // Heal shop-floor machines that appear on Scheduling but were saved with isActive=false
    if (!machine.isActive && (status === "active" || status === "maintenance" || !status)) {
      machine.isActive = true;
      await machineRepo.save(machine);
    }
  }

  const umRepo = AppDataSource.getRepository(UserMachine);
  const owned = await umRepo.find({
    where: { user: { id: user.id }, machine: { id: In(machineIds) } },
    relations: ["machine"],
  });
  if (owned.length > 0) {
    const names = owned.map((o) => o.machine?.name || `#${o.machine?.id}`).join(", ");
    throw Object.assign(new Error(`You already own: ${names}`), { status: 400 });
  }

  const pendingIds = await getPendingMachineIdsForUser(user.id);
  const alreadyPending = machineIds.filter((id) => pendingIds.includes(id));
  if (alreadyPending.length > 0) {
    throw Object.assign(
      new Error("One or more of these machines already have a pending approval request"),
      { status: 400 }
    );
  }

  const machinePayload = machines.map((m) => ({
    id: m.id,
    name: m.name,
    code: m.code,
    machineType: m.machineType,
    category: m.category,
  }));

  const actorRoleNorm = String(opts.actorRole || "").toLowerCase();
  if (
    opts.actorId === user.id &&
    (actorRoleNorm === "director" || actorRoleNorm === "admin")
  ) {
    await assignMachinesToUser(user.id, machines);
    return {
      pending: false,
      message:
        machines.length === 1
          ? machines[0].category === "process"
            ? "Process added successfully"
            : "Machine added successfully"
          : "Machines / processes added successfully",
      machines: machinePayload,
    };
  }

  const { status } = await resolveLeaveApproval({
    subject: user,
    actorId: opts.actorId,
    actorRole: opts.actorRole,
  });

  if (status === "approved") {
    await assignMachinesToUser(user.id, machines);
    return {
      pending: false,
      message:
        machines.length === 1
          ? machines[0].category === "process"
            ? "Process added successfully"
            : "Machine added successfully"
          : "Machines / processes added successfully",
      machines: machinePayload,
    };
  }

  const reqRepo = AppDataSource.getRepository(MachineAssignmentRequest);
  const saved = await reqRepo.save(
    reqRepo.create({
      userId: user.id,
      employeeName: user.fullName || "Employee",
      machineIds: machines.map((m) => m.id),
      machineNames: machines.map((m) => m.name),
      approvalStatus: "pending" as MachineAssignmentApprovalStatus,
      reviewedBy: null,
      reviewedAt: null,
    })
  );

  if (user.managerId) {
    const label =
      machines.length === 1
        ? machines[0].name
        : `${machines.length} machines/processes (${machines.map((m) => m.name).join(", ")})`;
    await notifyUser(
      user.managerId,
      `${user.fullName || "A machinist"} requested ${label}`,
      "machine_assignment",
      { requestId: saved.id, employeeId: user.id, machineIds: saved.machineIds }
    );
  }

  return {
    pending: true,
    message: user.managerId
      ? "Request sent to your line manager for approval"
      : "Request could not be routed — no line manager is set",
    request: saved,
    machines: machinePayload,
  };
}

export async function listPendingMachineAssignmentRequests(actorId: number) {
  const ids = await TeamOpsService.getDirectReportIds(actorId);
  if (ids.length === 0) return [];
  const rows = await AppDataSource.getRepository(MachineAssignmentRequest).find({
    where: { approvalStatus: "pending", userId: In(ids) },
    order: { createdAt: "ASC" },
  });
  return rows
    .filter((r) => r.userId !== actorId)
    .map((r) => ({
      id: r.id,
      kind: "machine_assignment" as const,
      employeeId: r.userId,
      employeeName: r.employeeName,
      machineIds: r.machineIds || [],
      machineNames: r.machineNames || [],
      createdAt: r.createdAt,
      approvalStatus: r.approvalStatus,
    }));
}

export async function reviewMachineAssignmentRequest(
  actorId: number,
  actorRole: string,
  requestId: number,
  status: "approved" | "rejected"
) {
  const repo = AppDataSource.getRepository(MachineAssignmentRequest);
  const row = await repo.findOne({ where: { id: requestId } });
  if (!row) {
    throw Object.assign(new Error("Machine assignment request not found"), { status: 404 });
  }
  if (row.approvalStatus !== "pending") {
    throw Object.assign(new Error("This request has already been reviewed"), { status: 400 });
  }
  if (row.userId === actorId) {
    throw Object.assign(new Error("You cannot approve your own machine request"), { status: 403 });
  }

  const allowed = await TeamOpsService.canManageEmployee(actorId, actorRole, row.userId);
  if (!allowed) {
    throw Object.assign(new Error("Only the line manager (or admin) can review machine requests"), {
      status: 403,
    });
  }
  if (actorRole !== "admin") {
    const target = await AppDataSource.getRepository(User).findOne({
      where: { id: row.userId },
      select: ["managerId"],
    });
    if (!target || target.managerId !== actorId) {
      throw Object.assign(new Error("Only the line manager can review this request"), {
        status: 403,
      });
    }
  }

  const actor = await AppDataSource.getRepository(User).findOne({
    where: { id: actorId },
    select: ["fullName"],
  });

  if (status === "approved") {
    const machines = await AppDataSource.getRepository(Machine).find({
      where: { id: In(row.machineIds || []), isActive: true },
    });
    await assignMachinesToUser(row.userId, machines);
  }

  row.approvalStatus = status;
  row.reviewedBy = actorId;
  row.reviewedAt = new Date();
  const saved = await repo.save(row);

  const names = (row.machineNames || []).join(", ") || "machine(s)";
  await notifyUser(
    row.userId,
    status === "approved"
      ? `Your request for ${names} was approved by ${actor?.fullName || "your manager"}`
      : `Your request for ${names} was rejected by ${actor?.fullName || "your manager"}`,
    "machine_assignment",
    { requestId: saved.id, status }
  );

  return saved;
}
