import { AppDataSource } from "../../config/data-source";
import { JobScheduleAssignment } from "../../entity/JobScheduleAssignment";
import { User } from "../../entity/User";
import { UserMachine } from "../../entity/UserMachine";
import { getActiveOperatorFromNotes, parseAssignmentNotes } from "../schedulingAssignmentMeta";
import { getMachineDirectAssigneeUserIds, getTagsForResource } from "./resourceTagAccess";
import { getTagMembersOrdered } from "./workflowAvailability";

export function getSetupCompletedByUserId(notes: string | null | undefined): number | null {
  const meta = parseAssignmentNotes(notes);
  const fromMeta = meta._setupCompletedByUserId;
  if (fromMeta != null && Number(fromMeta) > 0) return Number(fromMeta);
  const op = getActiveOperatorFromNotes(notes);
  return op.id;
}

/** User IDs on workflow tag(s) linked to this machine (priority order preserved). */
export async function getMachineWorkflowMemberIds(machineId: number): Promise<number[]> {
  const tags = await getTagsForResource(machineId);
  const ids = new Set<number>();
  for (const tag of tags) {
    const members = await getTagMembersOrdered(tag.id);
    for (const m of members) ids.add(m.employeeId);
  }
  return Array.from(ids);
}

/** Workflow tag members, or direct UserMachine assignees when the machine has no tags. */
export async function getMachineEligibleMemberIds(machineId: number): Promise<number[]> {
  const workflowIds = await getMachineWorkflowMemberIds(machineId);
  if (workflowIds.length > 0) return workflowIds;
  return getMachineDirectAssigneeUserIds(machineId);
}

export type FirstOffPermissionResult = { allowed: boolean; reason?: string };

/**
 * First-Off sign-off rules:
 * - Setup performer cannot sign off FO (conflict of interest)
 * - Admin / Director: always allowed (office sign-off)
 * - Any machinist or Admin & Machinist: allowed — machine assignment is NOT required for FO
 */
export async function canPerformFirstOffInspection(input: {
  userId: number | null;
  userRole?: string | null;
  alsoMachinistApproved?: boolean;
  assignment: JobScheduleAssignment;
}): Promise<FirstOffPermissionResult> {
  const { userId, userRole, alsoMachinistApproved, assignment } = input;
  if (!userId) return { allowed: false, reason: "Not signed in" };

  const setupBy = getSetupCompletedByUserId(assignment.notes);
  if (setupBy && setupBy === userId) {
    return {
      allowed: false,
      reason:
        "You completed setup on this operation and cannot also sign off First-Off inspection. Ask another eligible machinist or supervisor.",
    };
  }

  const role = String(userRole || "").toLowerCase();
  if (role === "director" || role === "admin") {
    return { allowed: true };
  }

  if (role === "machinist" || !!alsoMachinistApproved) {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason: "Only a machinist, Admin & Machinist, Admin, or Director can perform First-Off inspection.",
  };
}

export async function loadUserForWorkflowCheck(userId: number): Promise<{
  id: number;
  role: string;
  alsoMachinistApproved: boolean;
  fullName: string | null;
}> {
  const user = await AppDataSource.getRepository(User).findOne({
    where: { id: userId },
    select: ["id", "role", "alsoMachinistApprovedAt", "fullName"],
  });
  if (!user) throw new Error("User not found");
  return {
    id: user.id,
    role: String(user.role || ""),
    alsoMachinistApproved: !!user.alsoMachinistApprovedAt,
    fullName: user.fullName,
  };
}

export async function buildWorkflowTeamSummary(machineId: number | null | undefined): Promise<{
  workflow_team_name: string | null;
  workflow_team_members: Array<{ userId: number; name: string; priorityOrder: number }>;
}> {
  if (!machineId) return { workflow_team_name: null, workflow_team_members: [] };
  const tags = await getTagsForResource(machineId);
  const firstTag = tags.find((t) => t != null && typeof t.id === "number");
  if (firstTag) {
    const members = await getTagMembersOrdered(firstTag.id);
    return {
      workflow_team_name: firstTag.name,
      workflow_team_members: members
        .filter((m) => m != null && typeof m.employeeId === "number")
        .map((m) => ({
          userId: m.employeeId,
          name: m.employee?.fullName || `User #${m.employeeId}`,
          priorityOrder: m.priorityOrder,
        })),
    };
  }

  const owners = await AppDataSource.getRepository(UserMachine).find({
    where: { machine: { id: machineId } },
    relations: ["user"],
    order: { id: "ASC" },
  });
  if (!owners.length) return { workflow_team_name: null, workflow_team_members: [] };

  const withUser = owners.filter(
    (um) => um != null && um.user != null && typeof um.user.id === "number"
  );
  if (!withUser.length) return { workflow_team_name: null, workflow_team_members: [] };

  return {
    workflow_team_name: "Assigned operators",
    workflow_team_members: withUser.map((um, idx) => ({
      userId: um.user.id,
      name: um.user.fullName || `User #${um.user.id}`,
      priorityOrder: idx + 1,
    })),
  };
}
