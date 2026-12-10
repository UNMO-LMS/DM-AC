import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { Machine } from "../entity/Machine";
import { MachineMaintenance } from "../entity/MachineMaintenance";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import {
  AssignmentMachineIssue,
  getActiveMachineIssuesFromNotes,
  isHaltingMachineIssue,
  parseAssignmentNotes,
} from "./schedulingAssignmentMeta";

/** Machine-level shop-floor issue (Warning / Machine Down / Quality Alert). */
export interface MachineActiveBreakdown {
  id: string;
  title: string;
  severity: "warning" | "critical" | "quality";
  description: string;
  reportedByUserId: number | null;
  reportedByName: string | null;
  reportedAt: string;
  sourceAssignmentId: number;
  sourceJobId: number | null;
  /** True only for Machine Down + Halt — blocks all ops on the machine. */
  operationHalted?: boolean;
  status: "open";
}

/** Machine Down + Halt — blocks start/resume/complete on every op. */
export function isMachineBroken(
  machine: { activeBreakdown?: MachineActiveBreakdown | null } | null | undefined
): boolean {
  const bd = machine?.activeBreakdown;
  return Boolean(bd && bd.operationHalted);
}

/** Any open machine-level issue (warning / down / quality). */
export function hasMachineActiveIssue(
  machine: { activeBreakdown?: MachineActiveBreakdown | null } | null | undefined
): boolean {
  return Boolean(machine?.activeBreakdown);
}

export async function getMachineActiveBreakdown(
  machineId: number
): Promise<MachineActiveBreakdown | null> {
  const machine = await AppDataSource.getRepository(Machine).findOne({
    where: { id: machineId },
  });
  if (!machine?.activeBreakdown) return null;
  return machine.activeBreakdown as MachineActiveBreakdown;
}

export async function setMachineActiveBreakdown(
  machineId: number,
  breakdown: MachineActiveBreakdown
): Promise<Machine> {
  const repo = AppDataSource.getRepository(Machine);
  const machine = await repo.findOne({ where: { id: machineId } });
  if (!machine) throw new Error("Machine not found");

  const existing = machine.activeBreakdown as MachineActiveBreakdown | null;
  // Keep an existing halt as primary until resolved; non-halt reports don't overwrite it.
  if (existing?.operationHalted && !breakdown.operationHalted) {
    return machine;
  }

  machine.activeBreakdown = breakdown;
  return repo.save(machine);
}

/**
 * Clear machine-level issue and resolve every open machine issue on assignments
 * for that machine (Scheduling / Job / Machinist all clear together).
 */
export async function resolveMachineBreakdown(
  machineId: number,
  opts: {
    userId?: number | null;
    resolverName: string;
    resolutionNotes?: string;
    issueId?: string | null;
  }
): Promise<{
  machine: Machine;
  resolvedTitles: string[];
  clearedAssignmentIds: number[];
}> {
  const machineRepo = AppDataSource.getRepository(Machine);
  const assignmentRepo = AppDataSource.getRepository(JobScheduleAssignment);
  const machine = await machineRepo.findOne({ where: { id: machineId } });
  if (!machine) throw new Error("Machine not found");

  const resolvedTitles: string[] = [];
  const clearedAssignmentIds: number[] = [];
  const nowIso = new Date().toISOString();
  const notes = (opts.resolutionNotes || "").trim();

  const breakdown = machine.activeBreakdown as MachineActiveBreakdown | null;
  if (breakdown) {
    resolvedTitles.push(breakdown.title || "Machine Issue");
  }

  const assignments = await assignmentRepo.find({
    where: { machine: { id: machineId } },
    relations: ["job", "machine"],
  });

  for (const assignment of assignments) {
    const meta = parseAssignmentNotes(assignment.notes);
    let history = Array.isArray(meta._machineIssuesHistory)
      ? [...(meta._machineIssuesHistory as AssignmentMachineIssue[])]
      : [];
    let activeIssues = Array.isArray(meta._activeMachineIssues)
      ? [...(meta._activeMachineIssues as AssignmentMachineIssue[])]
      : meta._activeMachineIssue
        ? [meta._activeMachineIssue as AssignmentMachineIssue]
        : [];

    const openIssues = activeIssues.filter((i) => i && i.status === "open");
    if (openIssues.length === 0) continue;

    let changed = false;
    activeIssues = activeIssues.map((iss) => {
      if (!iss || iss.status !== "open") return iss;
      const resolvedObj: AssignmentMachineIssue = {
        ...iss,
        status: "resolved",
        resolvedByUserId: opts.userId ?? null,
        resolvedByName: opts.resolverName,
        resolvedAt: nowIso,
        resolutionNotes: notes,
      };
      if (!resolvedTitles.includes(iss.title)) resolvedTitles.push(iss.title);
      const histIdx = history.findIndex((h) => h.id === iss.id);
      if (histIdx >= 0) history[histIdx] = resolvedObj;
      else history.unshift(resolvedObj);
      changed = true;
      return resolvedObj;
    });

    if (!changed) continue;

    const remainingActive = activeIssues.filter((iss) => iss.status === "open");
    assignment.notes = JSON.stringify({
      ...meta,
      _activeMachineIssue: remainingActive.length > 0 ? remainingActive[0] : null,
      _activeMachineIssues: remainingActive,
      _machineIssuesHistory: history,
      _latestComment: `[Issue Resolved] ${resolvedTitles.join(", ") || "Machine Issue"} marked resolved by ${opts.resolverName}${notes ? ": " + notes : ""}`,
    });
    await assignmentRepo.save(assignment);
    clearedAssignmentIds.push(assignment.id);
  }

  machine.activeBreakdown = null;
  await machineRepo.save(machine);

  // Complete open shop-floor breakdown maintenance rows for this machine.
  try {
    const maintRepo = AppDataSource.getRepository(MachineMaintenance);
    const openBreakdowns = await maintRepo.find({
      where: {
        machine: { id: machineId },
        maintenanceType: "breakdown",
        status: In(["in_progress", "scheduled"]),
      },
    });
    for (const row of openBreakdowns) {
      if (String(row.description || "").includes("[Shop-Floor Issue]")) {
        row.status = "completed";
        row.completedAt = new Date();
        await maintRepo.save(row);
      }
    }
  } catch {
    /* ignore maintenance update errors */
  }

  return { machine, resolvedTitles, clearedAssignmentIds };
}

export async function assertMachineNotBroken(
  machineId: number | null | undefined,
  actionLabel: string,
  machineName?: string | null
): Promise<void> {
  if (!machineId) return;
  const machine = await AppDataSource.getRepository(Machine).findOne({
    where: { id: machineId },
  });
  if (!isMachineBroken(machine)) return;
  const name = machineName || machine?.name || `Machine #${machineId}`;
  throw new Error(
    `Cannot ${actionLabel}: ${name} is broken / down. Resolve the machine break before continuing.`
  );
}

/** Build machine-level issue payload from a reported shop-floor issue. */
export function buildMachineBreakdownFromIssue(
  issue: AssignmentMachineIssue,
  sourceAssignmentId: number,
  sourceJobId: number | null
): MachineActiveBreakdown {
  return {
    id: issue.id,
    title: issue.title,
    severity: issue.severity,
    description: issue.description || "",
    reportedByUserId: issue.reportedByUserId,
    reportedByName: issue.reportedByName,
    reportedAt: issue.reportedAt,
    sourceAssignmentId,
    sourceJobId,
    operationHalted: Boolean(issue.operationHalted),
    status: "open",
  };
}

export function getOpenHaltingIssuesFromAssignmentNotes(
  notes: string | null | undefined
): AssignmentMachineIssue[] {
  return getActiveMachineIssuesFromNotes(notes).filter((i) => isHaltingMachineIssue(i));
}
