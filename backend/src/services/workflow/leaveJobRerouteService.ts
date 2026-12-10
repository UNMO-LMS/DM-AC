import { In, IsNull } from "typeorm";
import { AppDataSource } from "../../config/data-source";
import { Notification } from "../../entity/Notification";
import { JobScheduleAssignment } from "../../entity/JobScheduleAssignment";
import { WorkflowTagMembership } from "../../entity/WorkflowTagMembership";
import { User } from "../../entity/User";
import { MachinistAbsence } from "../../entity/MachinistAbsence";
import { firstAvailableInTag, getTagMembersOrdered, isEmployeeUnavailable } from "./workflowAvailability";
import { taskScheduleMeta } from "./taskScheduleMeta";
import { tagNameOf } from "./workflowNotify";
import { getTagsForResource } from "./resourceTagAccess";
import { mergeAssignmentNotes, parseAssignmentNotes } from "../schedulingAssignmentMeta";
import { resolveJobDisplayRef } from "./jobDisplayRef";

const ASSIGNMENT_TYPES = ["your_turn", "handoff"];

const OPEN_STATUSES = [
  "pending",
  "scheduled",
  "setup_pending",
  "setup_ready",
  "running",
  "paused",
];

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function leaveOverlapsToday(startDate: string, endDate: string, today = todayIso()): boolean {
  return startDate <= today && endDate >= today;
}

async function userName(userId: number | null | undefined): Promise<string> {
  if (!userId) return "a teammate";
  const u = await AppDataSource.getRepository(User).findOne({
    where: { id: userId },
    select: ["id", "fullName"],
  });
  return u?.fullName?.trim() || `User #${userId}`;
}

function buildLeaveHierarchyMessage(fromName: string, toName: string, jobLabel: string): string {
  return `${fromName} is on leave, so ${jobLabel} has been automatically assigned to ${toName} based on the machinist priority hierarchy.`;
}

async function notifyLeaveReroute(opts: {
  toUserId: number;
  fromUserId: number | null;
  fromName: string;
  toName: string;
  message: string;
  meta: Record<string, unknown>;
  /** If false, ONLY send notification to opts.toUserId (no admin/team broadcast). Default true. */
  notifyAdmins?: boolean;
}) {
  const notifRepo = AppDataSource.getRepository(Notification);
  const userRepo = AppDataSource.getRepository(User);

  const notificationsToSave: any[] = [];

  if (opts.notifyAdmins === false) {
    // Single targeted notification to opts.toUserId ONLY (e.g. employee on leave)
    notificationsToSave.push(
      notifRepo.create({
        userId: opts.toUserId,
        message: opts.message,
        type: "job_leave_reroute",
        icon: "alert",
        meta: {
          ...opts.meta,
          previousAssigneeId: opts.fromUserId,
          previousAssigneeName: opts.fromName,
          toUserId: opts.toUserId,
          toName: opts.toName,
          fromLeaveReroute: true,
        },
        isRead: 0,
      })
    );
  } else {
    // 1) Target assignee notification ("assigned to You")
    let assigneeMsg = opts.message;
    if (opts.toName && assigneeMsg.includes(opts.toName)) {
      assigneeMsg = assigneeMsg.replace(opts.toName, "You");
    }
    notificationsToSave.push(
      notifRepo.create({
        userId: opts.toUserId,
        message: assigneeMsg,
        type: "job_leave_reroute",
        icon: "alert",
        meta: {
          ...opts.meta,
          previousAssigneeId: opts.fromUserId,
          previousAssigneeName: opts.fromName,
          toUserId: opts.toUserId,
          toName: opts.toName,
          fromLeaveReroute: true,
        },
        isRead: 0,
      })
    );

    // 2) Broadcast to rest of team / admins (excluding new assignee & employee on leave)
    const team = await userRepo.find({ select: ["id"] });
    for (const u of team) {
      if (u.id === opts.toUserId || (opts.fromUserId && u.id === opts.fromUserId)) {
        continue;
      }
      notificationsToSave.push(
        notifRepo.create({
          userId: u.id,
          message: opts.message, // Standard third-person message
          type: "job_leave_reroute",
          icon: "alert",
          meta: {
            ...opts.meta,
            previousAssigneeId: opts.fromUserId,
            previousAssigneeName: opts.fromName,
            toUserId: opts.toUserId,
            toName: opts.toName,
            fromLeaveReroute: true,
          },
          isRead: 0,
        })
      );
    }
  }

  if (notificationsToSave.length > 0) {
    await notifRepo.save(notificationsToSave);
  }
}

/**
 * If the assignment's responsible machinist is on leave (or unset), reassign to the
 * next available Machine|Process tag member and notify both sides.
 */
export async function ensureResponsibleAvailableForAssignment(
  assignmentId: number
): Promise<{
  reassigned: boolean;
  fromUserId: number | null;
  toUserId: number | null;
  message?: string;
}> {
  const repo = AppDataSource.getRepository(JobScheduleAssignment);
  const assignment = await repo.findOne({
    where: { id: assignmentId },
    relations: ["job", "machine"],
  });
  if (!assignment?.machine?.id) {
    return { reassigned: false, fromUserId: null, toUserId: null };
  }
  if (
    assignment.schedulingStatus === "completed" ||
    assignment.schedulingStatus === "cancelled"
  ) {
    return { reassigned: false, fromUserId: assignment.responsibleUserId, toUserId: null };
  }

  const tags = await getTagsForResource(assignment.machine.id);
  if (!tags.length) {
    return { reassigned: false, fromUserId: assignment.responsibleUserId, toUserId: null };
  }

  const currentId = assignment.responsibleUserId;
  if (currentId != null && !(await isEmployeeUnavailable(currentId))) {
    return { reassigned: false, fromUserId: currentId, toUserId: currentId };
  }

  let nextUserId: number | null = null;
  let usedTag = tags[0];
  let skippedPriorityOneId: number | null = null;
  let isHighestPriority = false;

  for (const tag of tags) {
    const members = await getTagMembersOrdered(tag.id);
    if (!members.length) continue;
    const next = await firstAvailableInTag(tag.id);
    if (!next) continue;
    const priorityOne = members[0];

    if (next.employeeId === currentId) {
      if (priorityOne && priorityOne.employeeId === currentId) {
        // Current assignee is Priority 1 (highest priority). Clear any stale _leaveReroute from notes.
        const meta = parseAssignmentNotes(assignment.notes);
        if (meta._leaveReroute) {
          delete meta._leaveReroute;
          assignment.notes = JSON.stringify(meta);
          await repo.save(assignment);
        }
      }
      return { reassigned: false, fromUserId: currentId, toUserId: currentId };
    }

    nextUserId = next.employeeId;
    usedTag = tag;

    if (priorityOne && priorityOne.employeeId === next.employeeId) {
      isHighestPriority = true;
    } else if (
      priorityOne &&
      priorityOne.employeeId !== next.employeeId &&
      (await isEmployeeUnavailable(priorityOne.employeeId))
    ) {
      skippedPriorityOneId = priorityOne.employeeId;
    }
    break;
  }

  if (!nextUserId || nextUserId === currentId) {
    return { reassigned: false, fromUserId: currentId, toUserId: currentId };
  }

  // If nextUserId is Highest Priority (Priority #1), OR if no higher-priority person was skipped because of leave:
  if (isHighestPriority || !skippedPriorityOneId) {
    assignment.responsibleUserId = nextUserId;
    // Clear any stale _leaveReroute note
    const meta = parseAssignmentNotes(assignment.notes);
    if (meta._leaveReroute) {
      delete meta._leaveReroute;
      assignment.notes = JSON.stringify(meta);
    }
    await repo.save(assignment);
    return { reassigned: true, fromUserId: currentId, toUserId: nextUserId };
  }

  const leaveFromId = skippedPriorityOneId;
  const fromName = await userName(leaveFromId);
  const toName = await userName(nextUserId);
  const display = await resolveJobDisplayRef(assignment.job);
  const jobLabel = display.jobLabel || `Job #${assignment.job?.id ?? assignment.id}`;

  const toMessage = buildLeaveHierarchyMessage(fromName, toName, jobLabel);
  const fromMessage = leaveFromId
    ? `While you are on leave, ${jobLabel} was automatically assigned to ${toName} based on the machinist priority hierarchy.`
    : null;

  assignment.responsibleUserId = nextUserId;
  assignment.notes = mergeAssignmentNotes(assignment.notes, {
    _leaveReroute: {
      fromUserId: leaveFromId,
      fromName,
      toUserId: nextUserId,
      toName,
      tagId: usedTag.id,
      tagName: usedTag.name,
      at: new Date().toISOString(),
      reason: "assignee_on_leave",
      message: toMessage,
    },
  });
  await repo.save(assignment);

  const meta = {
    assignmentId: assignment.id,
    jobId: display.productionJobId ?? display.operationJobId,
    machineId: assignment.machine.id,
    tagId: usedTag.id,
    tagName: usedTag.name,
    actionUrl: `/machinist-portal/jobs/${assignment.id}`,
  };

  await notifyLeaveReroute({
    toUserId: nextUserId,
    fromUserId: leaveFromId,
    fromName,
    toName,
    message: toMessage,
    meta,
  });

  if (leaveFromId && fromMessage && leaveFromId !== nextUserId) {
    await notifyLeaveReroute({
      toUserId: leaveFromId,
      fromUserId: leaveFromId,
      fromName,
      toName,
      message: fromMessage,
      meta,
      notifyAdmins: false,
    });
  }

  console.log(
    `[LeaveReroute] Assignment ${assignment.id}: ${fromName} → ${toName} (on leave)`
  );

  return {
    reassigned: true,
    fromUserId: leaveFromId,
    toUserId: nextUserId,
    message: toMessage,
  };
}

/** After creating assignments, set leave-aware responsible machinist and notify if needed. */
export async function assignResponsibleForNewAssignments(
  assignmentIds: number[]
): Promise<void> {
  for (const id of assignmentIds) {
    if (!id) continue;
    try {
      await ensureResponsibleAvailableForAssignment(id);
    } catch (err) {
      console.warn(`[LeaveReroute] Failed to assign responsible for assignment ${id}:`, err);
    }
  }
}

/**
 * When leave is approved (and active today): reassign pending document section tasks
 * and open shop-floor ops to the next available tag member, with clear notifications.
 */
export async function rerouteWorkOnEmployeeLeave(
  employeeId: number,
  absence: {
    id: number;
    startDate: string;
    endDate: string;
  },
  opts?: { force?: boolean }
) {
  if (!opts?.force && !leaveOverlapsToday(absence.startDate, absence.endDate)) {
    return { documentTasksRerouted: 0, jobOpsNotified: 0, skipped: "leave_not_active_today" as const };
  }

  const notifRepo = AppDataSource.getRepository(Notification);
  const fromName = await userName(employeeId);
  const memberships = await AppDataSource.getRepository(WorkflowTagMembership).find({
    where: { employeeId },
    relations: ["tag"],
  });

  let documentTasksRerouted = 0;
  let jobOpsNotified = 0;

  // 1) Pending document section assignments owned by this employee → next tag member
  const pending = await notifRepo
    .createQueryBuilder("n")
    .where("n.userId = :employeeId", { employeeId })
    .andWhere("n.type IN (:...types)", { types: ASSIGNMENT_TYPES })
    .orderBy("n.createdAt", "DESC")
    .take(100)
    .getMany();

  for (const n of pending) {
    const meta = (n.meta || {}) as Record<string, any>;
    if (meta.taskStatus === "completed") continue;
    const tagId = Number(meta.tagId);
    if (!tagId) continue;

    const next = await firstAvailableInTag(tagId);
    if (!next || next.employeeId === employeeId) continue;

    meta.taskStatus = "completed";
    meta.completedReason = "leave_reroute";
    meta.reroutedTo = next.employeeId;
    n.meta = meta;
    n.isRead = 1;
    await notifRepo.save(n);

    const tagName = (await tagNameOf(tagId)) || meta.tagName || "tag";
    const entityLabel =
      meta.entityType && meta.entityId
        ? `${String(meta.entityType).replace(/_/g, " ")} #${meta.entityId}`
        : "a document";
    const section = meta.sectionKey ? ` (${String(meta.sectionKey).replace(/_/g, " ")})` : "";
    const toName = await userName(next.employeeId);

    await notifRepo.save(
      notifRepo.create({
        userId: next.employeeId,
        message: `${fromName} is on leave — ${entityLabel}${section} is now assigned to you.`,
        type: "your_turn",
        icon: "task",
        meta: {
          ...meta,
          taskStatus: "pending",
          tagId,
          tagName,
          fromLeaveReroute: true,
          previousAssigneeId: employeeId,
          previousAssigneeName: fromName,
          toName,
          absenceId: absence.id,
          ...taskScheduleMeta(),
        },
        isRead: 0,
      })
    );
    documentTasksRerouted += 1;
  }

  // 2) Shop-floor ops this employee is responsible for → next available tag member
  for (const m of memberships) {
    const tag = m.tag;
    if (!tag) continue;
    if (tag.tagType !== "machine" && tag.tagType !== "process") continue;
    if (!tag.resourceId) continue;

    const next = await firstAvailableInTag(tag.id);
    if (!next || next.employeeId === employeeId) continue;
    const toName = await userName(next.employeeId);

    const members = await getTagMembersOrdered(tag.id);
    const priorityOne = members[0];
    const isTargetHighestPriority = priorityOne && priorityOne.employeeId === next.employeeId;

    const assignRepo = AppDataSource.getRepository(JobScheduleAssignment);
    const open = await assignRepo.find({
      where: [
        {
          machine: { id: tag.resourceId },
          responsibleUserId: employeeId,
          schedulingStatus: In(OPEN_STATUSES),
        },
        {
          machine: { id: tag.resourceId },
          responsibleUserId: IsNull(),
          schedulingStatus: In(OPEN_STATUSES),
        },
      ],
      relations: ["job", "machine"],
      take: 50,
    });

    if (!open.length) continue;

    const reassignedIds: number[] = [];
    for (const a of open) {
      if (a.responsibleUserId != null && a.responsibleUserId !== employeeId) continue;

      a.responsibleUserId = next.employeeId;

      if (isTargetHighestPriority) {
        const meta = parseAssignmentNotes(a.notes);
        if (meta._leaveReroute) {
          delete meta._leaveReroute;
          a.notes = JSON.stringify(meta);
        }
        await assignRepo.save(a);
        reassignedIds.push(a.id);
        continue;
      }

      const display = await resolveJobDisplayRef(a.job);
      const jobLabel = display.jobLabel || `Job #${a.job?.id ?? a.id}`;
      const toMessage = buildLeaveHierarchyMessage(fromName, toName, jobLabel);

      a.notes = mergeAssignmentNotes(a.notes, {
        _leaveReroute: {
          fromUserId: employeeId,
          fromName,
          toUserId: next.employeeId,
          toName,
          absenceId: absence.id,
          tagId: tag.id,
          tagName: tag.name,
          at: new Date().toISOString(),
          reason: "leave_approved_or_started",
          message: toMessage,
        },
      });
      await assignRepo.save(a);
      reassignedIds.push(a.id);

      await notifyLeaveReroute({
        toUserId: next.employeeId,
        fromUserId: employeeId,
        fromName,
        toName,
        message: toMessage,
        meta: {
          assignmentId: a.id,
          jobId: display.productionJobId ?? display.operationJobId,
          machineId: tag.resourceId,
          absenceId: absence.id,
          tagId: tag.id,
          tagName: tag.name,
          actionUrl: `/machinist-portal/jobs/${a.id}`,
        },
      });
    }

    if (reassignedIds.length) {
      await notifyLeaveReroute({
        toUserId: employeeId,
        fromUserId: employeeId,
        fromName,
        toName,
        message: `While you are on leave (${absence.startDate} → ${absence.endDate}), ${reassignedIds.length} open operation(s) on ${open[0].machine?.name || tag.name} were automatically assigned to ${toName} based on the machinist priority hierarchy.`,
        meta: {
          absenceId: absence.id,
          machineId: tag.resourceId,
          assignmentIds: reassignedIds,
          tagId: tag.id,
          tagName: tag.name,
          actionUrl: "/machinist-portal",
        },
        // Admins already notified per-operation above.
        notifyAdmins: false,
      });
      jobOpsNotified += reassignedIds.length;
    }
  }

  return { documentTasksRerouted, jobOpsNotified };
}

/**
 * Morning / leave-start: reroute work for everyone whose approved leave starts or covers today.
 */
export async function rerouteWorkForLeaveActiveToday() {
  const today = todayIso();
  const absences = await AppDataSource.getRepository(MachinistAbsence)
    .createQueryBuilder("a")
    .where("a.approval_status = :st", { st: "approved" })
    .andWhere("a.start_date <= :today", { today })
    .andWhere("a.end_date >= :today", { today })
    .getMany();

  let totalDocs = 0;
  let totalJobs = 0;
  for (const a of absences) {
    const result = await rerouteWorkOnEmployeeLeave(
      a.machinistId,
      { id: a.id, startDate: a.startDate, endDate: a.endDate },
      { force: true }
    );
    totalDocs += result.documentTasksRerouted;
    totalJobs += result.jobOpsNotified;
  }

  return { absences: absences.length, documentTasksRerouted: totalDocs, jobOpsNotified: totalJobs };
}

/** When assigning a new job, build a leave-aware message if priority #1 is unavailable. */
export async function describeLeaveAwareAssignment(
  machineId: number,
  responsibleUserId: number | null,
  jobLabel?: string
): Promise<string | null> {
  if (!responsibleUserId) return null;
  const tags = await getTagsForResource(machineId);
  for (const tag of tags) {
    const members = await getTagMembersOrdered(tag.id);
    if (!members.length) continue;
    const priorityOne = members[0];
    if (priorityOne.employeeId === responsibleUserId) return null;
    if (await isEmployeeUnavailable(priorityOne.employeeId)) {
      const fromName = priorityOne.employee?.fullName?.trim() || `User #${priorityOne.employeeId}`;
      const toName = await userName(responsibleUserId);
      return buildLeaveHierarchyMessage(fromName, toName, jobLabel || "this job");
    }
  }
  return null;
}
