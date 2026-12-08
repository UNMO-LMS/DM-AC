import { In } from "typeorm";
import { AppDataSource } from "../../config/data-source";
import { UserMachine } from "../../entity/UserMachine";
import { WorkflowTag } from "../../entity/WorkflowTag";
import { WorkflowTagMembership } from "../../entity/WorkflowTagMembership";
import { Machine } from "../../entity/Machine";
import { JobScheduleAssignment } from "../../entity/JobScheduleAssignment";
import { Notification } from "../../entity/Notification";
import { User } from "../../entity/User";
import {
  firstAvailableInTag,
  getTagMembersOrdered,
  isEmployeeUnavailable,
} from "./workflowAvailability";
import { mergeAssignmentNotes } from "../schedulingAssignmentMeta";
import { resolveJobDisplayRef } from "./jobDisplayRef";
import { JobStatusNotificationService } from "../jobStatusNotificationService";
import {
  getActiveOperatorFromNotes,
  isSetupAwaitingLabor,
  isInActiveLaborPhase,
} from "../schedulingAssignmentMeta";

/** Machine IDs owned via UserMachine (legacy direct ownership). */
export async function getOwnedMachineIdsForUser(userId: number): Promise<number[]> {
  const userMachines = await AppDataSource.getRepository(UserMachine).find({
    where: { user: { id: userId } },
    relations: ["machine"],
  });
  return userMachines.map((um) => um.machine?.id).filter((id): id is number => !!id);
}

/** Machine|Process tags the user belongs to (with linked resource). */
export async function getUserResourceTagMemberships(userId: number) {
  const memberships = await AppDataSource.getRepository(WorkflowTagMembership).find({
    where: { employeeId: userId },
    relations: ["tag", "tag.resource"],
  });
  return memberships.filter(
    (m) =>
      m.tag &&
      (m.tag.tagType === "machine" || m.tag.tagType === "process") &&
      !!m.tag.resourceId
  );
}

/** Workflow tags linked to a machine/process resource. */
export async function getTagsForResource(resourceId: number): Promise<WorkflowTag[]> {
  return AppDataSource.getRepository(WorkflowTag).find({
    where: {
      resourceId,
      tagType: In(["machine", "process"] as any),
    },
    order: { id: "ASC" },
  });
}

/** User IDs directly assigned to a machine via UserMachine (no workflow tags). */
export async function getMachineDirectAssigneeUserIds(machineId: number): Promise<number[]> {
  const owners = await AppDataSource.getRepository(UserMachine).find({
    where: { machine: { id: machineId } },
    relations: ["user"],
    order: { id: "ASC" },
  });
  return owners.map((um) => um.user?.id).filter((id): id is number => !!id);
}

/** First available member across tags linked to this machine (priority #1 of first tag with members). */
export async function resolveResponsibleUserIdForMachine(machineId: number): Promise<number | null> {
  const tags = await getTagsForResource(machineId);
  for (const tag of tags) {
    const first = await firstAvailableInTag(tag.id);
    if (first) return first.employeeId;
  }

  const directAssignees = await getMachineDirectAssigneeUserIds(machineId);
  return directAssignees[0] ?? null;
}

/**
 * Candidate machines for loading assignments:
 * - UserMachine ownership
 * - Any Machine|Process tag the user belongs to (filtered later by responsibleUserId)
 */
export async function getCandidateMachineIdsForUser(userId: number): Promise<{
  ownedMachineIds: number[];
  tagMachineIds: number[];
  allMachineIds: number[];
}> {
  const ownedMachineIds = await getOwnedMachineIdsForUser(userId);
  const tagMemberships = await getUserResourceTagMemberships(userId);
  const tagMachineIds = [
    ...new Set(tagMemberships.map((m) => m.tag.resourceId!).filter(Boolean)),
  ];
  const allMachineIds = [...new Set([...ownedMachineIds, ...tagMachineIds])];
  return { ownedMachineIds, tagMachineIds, allMachineIds };
}

/**
 * Visibility / operate rights for shop-floor ops:
 * - Any machinist on the machine team (workflow tag or UserMachine) can see all ops on that machine
 */
export async function userIsMachineTeamMember(userId: number, machineId: number): Promise<boolean> {
  const tags = await getTagsForResource(machineId);
  if (tags.length > 0) {
    for (const tag of tags) {
      const members = await getTagMembersOrdered(tag.id);
      if (members.some((m) => m.employeeId === userId)) return true;
    }
    return false;
  }
  const directAssignees = await getMachineDirectAssigneeUserIds(machineId);
  return directAssignees.includes(userId);
}

export async function userCanSeeAssignment(
  userId: number,
  assignment: JobScheduleAssignment,
  ownedMachineIds: Set<number>
): Promise<boolean> {
  const machineId = assignment.machine?.id;
  if (!machineId) return false;

  if (ownedMachineIds.has(machineId)) return true;
  return userIsMachineTeamMember(userId, machineId);
}

/**
 * Machinist portal visibility:
 * - Setup: machine assignees / workflow team (userCanSeeAssignment)
 * - Labor awaiting start or active labor: any machinist on the portal
 * - Always: operators who are active or appear in the session log
 */
export async function machinistCanViewAssignment(
  userId: number,
  assignment: JobScheduleAssignment,
  ownedMachineIds: Set<number>
): Promise<boolean> {
  if (assignment.machine?.category === "subcontractor") return false;
  return true;
}

/** Assigned operator IDs for a machine (workflow tag members, else UserMachine assignees). */
async function getEligibleOperatorIdsForMachine(machineId: number): Promise<number[]> {
  const tags = await getTagsForResource(machineId);
  if (tags.length > 0) {
    const ids = new Set<number>();
    for (const tag of tags) {
      const members = await getTagMembersOrdered(tag.id);
      for (const m of members) ids.add(m.employeeId);
    }
    return Array.from(ids);
  }
  return getMachineDirectAssigneeUserIds(machineId);
}

/** True when user has a machinist-capable role. */
async function userCanControlLabor(userId: number): Promise<boolean> {
  const user = await AppDataSource.getRepository(User).findOne({
    where: { id: userId },
    select: ["id", "role", "alsoMachinistApprovedAt"],
  });
  if (!user) return false;
  const role = String(user.role || "").toLowerCase();
  return role === "machinist" || role === "director" || role === "admin" || !!user.alsoMachinistApprovedAt;
}

/**
 * Throws when the user may not operate this assignment.
 * - Machine has assignees → only those assignees may start setup/runtime
 * - Machine has no assignees → any machinist-capable user may start
 * - Once setup or runtime is started, only the active operator may pause/complete it
 */
export async function assertUserCanOperateAssignment(
  userId: number | undefined,
  assignment: JobScheduleAssignment,
  options?: { phase?: "setup" | "labor" | "any" }
): Promise<void> {
  if (!userId) return;
  const machineId = assignment.machine?.id;
  if (!machineId) return;

  const phase = options?.phase ?? "any";
  const eligibleIds = await getEligibleOperatorIdsForMachine(machineId);
  const isAssignedOperator = eligibleIds.includes(userId);
  // Open to any machinist only when the machine has no assigned operators.
  const openToAnyMachinist = eligibleIds.length === 0;

  if (!(await userCanControlLabor(userId))) {
    throw new Error(
      phase === "labor"
        ? "Only machinists can control labor on this operation."
        : "Only machinists can run setup on this operation."
    );
  }

  if (!openToAnyMachinist && !isAssignedOperator) {
    throw new Error(
      phase === "labor"
        ? "Only assigned operators on this machine can run labor."
        : "You are not assigned to this machine for setup. Only assigned operators can run setup."
    );
  }

  const activeOp = getActiveOperatorFromNotes(assignment.notes);

  // Runtime already started — only the operator who started it may pause/complete/control.
  if (phase === "labor" || phase === "any") {
    if (isInActiveLaborPhase(assignment) && activeOp.id && activeOp.id !== userId) {
      throw new Error(
        `Only ${activeOp.name || "the machinist running labor"} can pause or complete this runtime.`
      );
    }
    if (phase === "labor") return;
  }

  // Setup actively running or paused mid-setup — only that operator may control it.
  const setupNotFinished =
    !assignment.actualOperationStartTime && !isSetupAwaitingLabor(assignment);
  const setupActiveOrPaused =
    setupNotFinished &&
    (assignment.schedulingStatus === "setup_ready" || assignment.schedulingStatus === "paused");

  if (setupActiveOrPaused && activeOp.id && activeOp.id !== userId) {
    throw new Error(
      `Only ${activeOp.name || "the machinist running setup"} can pause or control this setup until setup is marked complete.`
    );
  }
}

/** True when the current user can pass this op to a lower-priority available teammate. */
export async function canHandoffAssignment(
  assignmentId: number,
  fromUserId: number
): Promise<{ canHandoff: boolean; nextName?: string; tagName?: string }> {
  const assignment = await AppDataSource.getRepository(JobScheduleAssignment).findOne({
    where: { id: assignmentId },
    relations: ["machine"],
  });
  if (!assignment?.machine?.id) return { canHandoff: false };
  if (assignment.schedulingStatus === "completed" || assignment.schedulingStatus === "cancelled") {
    return { canHandoff: false };
  }
  if (
    assignment.responsibleUserId != null &&
    assignment.responsibleUserId !== fromUserId
  ) {
    return { canHandoff: false };
  }

  // Must be currently responsible (or legacy null while being first available)
  if (assignment.responsibleUserId == null) {
    const primary = await resolveResponsibleUserIdForMachine(assignment.machine.id);
    if (primary !== fromUserId) return { canHandoff: false };
  }

  const tags = await getTagsForResource(assignment.machine.id);
  for (const tag of tags) {
    const members = await getTagMembersOrdered(tag.id);
    const from = members.find((m) => m.employeeId === fromUserId);
    if (!from) continue;

    for (const m of members) {
      if (m.priorityOrder <= from.priorityOrder) continue;
      if (await isEmployeeUnavailable(m.employeeId)) continue;
      return {
        canHandoff: true,
        nextName: m.employee?.fullName || `User #${m.employeeId}`,
        tagName: tag.name,
      };
    }
  }

  return { canHandoff: false };
}

/** Machines shown in machinist "my machines" — always include owned; also tag-responsible. */
export async function getVisibleMachineIdsForUser(userId: number): Promise<number[]> {
  const { ownedMachineIds, tagMachineIds } = await getCandidateMachineIdsForUser(userId);
  const ids = new Set<number>(ownedMachineIds);

  for (const mid of tagMachineIds) {
    if (ids.has(mid)) continue;
    const primary = await resolveResponsibleUserIdForMachine(mid);
    if (primary === userId) {
      ids.add(mid);
      continue;
    }
    const held = await AppDataSource.getRepository(JobScheduleAssignment).count({
      where: {
        machine: { id: mid },
        responsibleUserId: userId,
        schedulingStatus: In([
          "pending",
          "scheduled",
          "setup_pending",
          "setup_ready",
          "running",
          "paused",
        ]),
      },
    });
    if (held > 0) ids.add(mid);
  }

  return Array.from(ids);
}

/**
 * User IDs who should be notified for a machine event.
 *
 * - Tagged machines: only the current responsible user should receive machine alerts.
 * - Untagged machines: any UserMachine owner is considered assigned and receives notifications.
 */
export async function getResourceNotifyUserIds(machineId: number): Promise<number[]> {
  const ids = new Set<number>();
  const tags = await getTagsForResource(machineId);

  if (tags.length > 0) {
    const responsible = await resolveResponsibleUserIdForMachine(machineId);
    if (responsible) ids.add(responsible);
    return Array.from(ids);
  }

  const owners = await AppDataSource.getRepository(UserMachine).find({
    where: { machine: { id: machineId } },
    relations: ["user"],
  });
  for (const um of owners) {
    if (um.user?.id) ids.add(um.user.id);
  }

  return Array.from(ids);
}

export async function validateTagResource(
  tagType: string,
  resourceId: number | null | undefined
): Promise<{ ok: true; resourceId: number | null } | { ok: false; message: string }> {
  const type = String(tagType || "other").toLowerCase();
  if (type !== "machine" && type !== "process" && type !== "other") {
    return { ok: false, message: "tagType must be machine, process, or other" };
  }
  if (type === "other") {
    return { ok: true, resourceId: null };
  }
  if (!resourceId) {
    return { ok: false, message: `Select a ${type} for this tag type` };
  }
  const machine = await AppDataSource.getRepository(Machine).findOne({
    where: { id: Number(resourceId) },
  });
  if (!machine) return { ok: false, message: "Linked resource not found" };
  if (machine.category !== type) {
    return { ok: false, message: `Selected resource must be a ${type}` };
  }
  return { ok: true, resourceId: machine.id };
}

/** Notify first available (or all available) members of tags linked to a machine. */
export async function notifyResourceTagOnMachineChange(params: {
  machineId: number;
  message: string;
  type?: string;
  meta?: Record<string, unknown>;
  preferFirstAvailableOnly?: boolean;
  /** When set, notify this user instead of resolving first available. */
  responsibleUserId?: number | null;
}) {
  const repo = AppDataSource.getRepository(Notification);

  if (params.preferFirstAvailableOnly || params.responsibleUserId != null) {
    const userId =
      params.responsibleUserId != null
        ? params.responsibleUserId
        : await resolveResponsibleUserIdForMachine(params.machineId);
    if (!userId) return;
    const tags = await getTagsForResource(params.machineId);
    await repo.save(
      repo.create({
        userId,
        message: params.message,
        type: params.type || "machine_transfer",
        icon: "task",
        meta: {
          ...(params.meta || {}),
          tagId: tags[0]?.id,
          machineId: params.machineId,
        },
        isRead: 0,
      })
    );
    return;
  }

  const tags = await getTagsForResource(params.machineId);
  for (const tag of tags) {
    const members = await getTagMembersOrdered(tag.id);
    for (const m of members) {
      if (await isEmployeeUnavailable(m.employeeId)) continue;
      await repo.save(
        repo.create({
          userId: m.employeeId,
          message: params.message,
          type: params.type || "machine_transfer",
          icon: "alert",
          meta: { ...(params.meta || {}), tagId: tag.id, machineId: params.machineId },
          isRead: 0,
        })
      );
    }
  }
}

/**
 * Pass responsibility for an assignment to the next available lower-priority
 * member in a Machine|Process tag that covers this machine.
 */
export async function handoffAssignmentResponsibility(params: {
  assignmentId: number;
  fromUserId: number;
}) {
  const repo = AppDataSource.getRepository(JobScheduleAssignment);
  const assignment = await repo.findOne({
    where: { id: params.assignmentId },
    relations: ["job", "job.item", "machine"],
  });
  if (!assignment?.machine?.id) throw new Error("Assignment not found");

  if (
    assignment.responsibleUserId != null &&
    assignment.responsibleUserId !== params.fromUserId
  ) {
    throw new Error("Only the current responsible person can pass this operation");
  }

  const tags = await getTagsForResource(assignment.machine.id);
  let nextUserId: number | null = null;
  let usedTag: WorkflowTag | null = null;

  for (const tag of tags) {
    const members = await getTagMembersOrdered(tag.id);
    const from = members.find((m) => m.employeeId === params.fromUserId);
    if (!from) continue;

    for (const m of members) {
      if (m.priorityOrder <= from.priorityOrder) continue;
      if (await isEmployeeUnavailable(m.employeeId)) continue;
      nextUserId = m.employeeId;
      usedTag = tag;
      break;
    }
    if (nextUserId) break;
  }

  if (!nextUserId || !usedTag) {
    throw new Error("No lower-priority available teammate in this tag to pass to");
  }

  const userRepo = AppDataSource.getRepository(User);
  const [fromUser, toUser] = await Promise.all([
    userRepo.findOne({ where: { id: params.fromUserId }, select: ["id", "fullName"] }),
    userRepo.findOne({ where: { id: nextUserId }, select: ["id", "fullName"] }),
  ]);
  const fromName = fromUser?.fullName?.trim() || `User #${params.fromUserId}`;
  const toName = toUser?.fullName?.trim() || `User #${nextUserId}`;

  // Ensure item is loaded for production-job resolution
  const job = assignment.job;

  const display = await resolveJobDisplayRef(job);
  const machineName = assignment.machine.name;
  const opPart = display.opLabel ? ` (${display.opLabel})` : "";
  const message = `${display.jobLabel}${opPart} was transferred from ${fromName} to ${toName} on ${machineName}.`;

  assignment.responsibleUserId = nextUserId;
  assignment.notes = mergeAssignmentNotes(assignment.notes, {
    _handoff: {
      fromUserId: params.fromUserId,
      fromName,
      toUserId: nextUserId,
      toName,
      tagId: usedTag.id,
      tagName: usedTag.name,
      at: new Date().toISOString(),
      productionJobId: display.productionJobId,
      operationJobId: display.operationJobId,
      message,
    },
  });
  await repo.save(assignment);

  const notifRepo = AppDataSource.getRepository(Notification);
  const metaBase = {
    assignmentId: assignment.id,
    jobId: display.productionJobId ?? display.operationJobId,
    operationJobId: display.operationJobId,
    productionJobId: display.productionJobId,
    machineId: assignment.machine.id,
    tagId: usedTag.id,
    tagName: usedTag.name,
    fromUserId: params.fromUserId,
    fromName,
    toUserId: nextUserId,
    toName,
    taskStatus: "pending",
  };

  const recipientIds = new Set<number>([nextUserId, params.fromUserId]);
  try {
    const admins = await JobStatusNotificationService.getRecipientUserIds(assignment.machine.id);
    for (const id of admins) recipientIds.add(id);
  } catch {
    /* still notify A/B */
  }

  const payloads = [...recipientIds].map((userId) => {
    let personalized = message;
    if (userId === nextUserId) {
      personalized = `${display.jobLabel}${opPart} on ${machineName} was transferred to you from ${fromName}.`;
    } else if (userId === params.fromUserId) {
      personalized = `You transferred ${display.jobLabel}${opPart} on ${machineName} to ${toName}.`;
    }
    return notifRepo.create({
      userId,
      message: personalized,
      type: "job_handoff",
      icon: "task",
      meta: {
        ...metaBase,
        actionUrl:
          userId === nextUserId || userId === params.fromUserId
            ? `/machinist-portal/jobs/${assignment.id}`
            : `/scheduling`,
      },
      isRead: 0,
    });
  });
  await notifRepo.save(payloads);

  return {
    ok: true,
    assignmentId: assignment.id,
    responsibleUserId: nextUserId,
    tagId: usedTag.id,
    tagName: usedTag.name,
    fromName,
    toName,
    message,
  };
}
