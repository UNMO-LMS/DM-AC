import { In, IsNull, Not } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";
import { OrgRole } from "../entity/OrgRole";
import { MachinistAbsence } from "../entity/MachinistAbsence";

export type OrgTreeNode = {
  id: number;
  fullName: string;
  email: string;
  roleName: string;
  orgRoleId: number | null;
  isDirectorTier: boolean;
  accessTier: string;
  reportsToUserId: number | null;
  contractedHours: number;
  holidayRemaining: number;
  holidayEntitlement: number;
  /** Direct reports in the working hierarchy (not workflow tags). */
  tagCount: number;
  tags: string[];
  profileImage: string | null;
  avatarPresetId: string | null;
  children: OrgTreeNode[];
};

function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Normalize MySQL DATE / Date / ISO strings to YYYY-MM-DD for safe compare. */
function asYmd(value: string | Date | null | undefined): string | null {
  if (value == null) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    // Use UTC date parts — MySQL DATE often arrives as UTC midnight.
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, "0");
    const day = String(value.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
  const s = String(value).trim();
  if (!s) return null;
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
}

function daysInclusive(start: string, end: string): number {
  const a = new Date(start + "T00:00:00Z");
  const b = new Date(end + "T00:00:00Z");
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  return Math.floor(Math.max(0, b.getTime() - a.getTime()) / 86400000) + 1;
}

function overlapDays(start: string, end: string, rangeStart: string, rangeEnd: string): number {
  const s = start > rangeStart ? start : rangeStart;
  const e = end < rangeEnd ? end : rangeEnd;
  if (s > e) return 0;
  return daysInclusive(s, e);
}

function isDirectorTitle(designation: string | null | undefined): boolean {
  return (designation || "").trim().toLowerCase() === "director";
}

export class OrgTreeService {
  /** Collect descendant ids of `rootId` (not including root). */
  static collectDescendantIds(users: User[], rootId: number): Set<number> {
    const byManager = new Map<number, number[]>();
    for (const u of users) {
      if (!u.managerId) continue;
      const list = byManager.get(u.managerId) || [];
      list.push(u.id);
      byManager.set(u.managerId, list);
    }
    const out = new Set<number>();
    const stack = [...(byManager.get(rootId) || [])];
    while (stack.length) {
      const id = stack.pop()!;
      if (out.has(id)) continue;
      out.add(id);
      for (const child of byManager.get(id) || []) stack.push(child);
    }
    return out;
  }

  static wouldCreateCycle(users: User[], employeeId: number, newManagerId: number | null): boolean {
    if (newManagerId == null) return false;
    if (employeeId === newManagerId) return true;
    const descendants = this.collectDescendantIds(users, employeeId);
    return descendants.has(newManagerId);
  }

  static async getTree() {
    const userRepo = AppDataSource.getRepository(User);
    const roleRepo = AppDataSource.getRepository(OrgRole);
    const absenceRepo = AppDataSource.getRepository(MachinistAbsence);

    const users = await userRepo.find({
      where: { approvalStatus: In(["approved", "pending"] as any) },
      order: { fullName: "ASC" },
    });
    const roles = await roleRepo.find({ where: { isActive: true }, order: { sortOrder: "ASC" } });
    const roleById = new Map(roles.map((r) => [r.id, r]));
    const directorOrgRole = roles.find((r) => r.isDirectorTier) || null;

    // Heal stale org_role_id for directors (e.g. race left them on General Manager).
    const usersToHeal: User[] = [];
    for (const u of users) {
      const orgRole = u.orgRoleId ? roleById.get(u.orgRoleId) : null;
      const isDirector = u.role === "director";
      if (isDirector && directorOrgRole && (!orgRole || !orgRole.isDirectorTier)) {
        u.orgRoleId = directorOrgRole.id;
        usersToHeal.push(u);
      } else if (!isDirector && orgRole?.isDirectorTier) {
        // Stuck on Director org role with a non-director title — map by designation/role.
        const byName = (u.designation || "").trim()
          ? roles.find((r) => r.name.trim().toLowerCase() === (u.designation || "").trim().toLowerCase())
          : undefined;
        u.orgRoleId =
          (byName && !byName.isDirectorTier ? byName.id : null) ??
          roles.find((r) => !r.isDirectorTier && r.accessTier === u.role)?.id ??
          roles.find((r) => !r.isDirectorTier)?.id ??
          null;
        usersToHeal.push(u);
      }
    }
    if (usersToHeal.length) {
      await userRepo.save(usersToHeal);
    }

    const year = new Date().getFullYear();
    const yearStart = `${year}-01-01`;
    const yearEnd = `${year}-12-31`;
    const ids = users.map((u) => u.id);
    const absences =
      ids.length === 0
        ? []
        : await absenceRepo.find({
            where: {
              machinistId: In(ids),
              approvalStatus: "approved",
              startDate: Not(IsNull()) as any,
            },
          });

    const holidayTaken = new Map<number, number>();
    for (const a of absences) {
      if (a.absenceType !== "holiday" && a.absenceType !== "personal") continue;
      const start = asYmd(a.startDate);
      const end = asYmd(a.endDate);
      if (!start || !end) continue;
      const days = overlapDays(start, end, yearStart, yearEnd);
      holidayTaken.set(a.machinistId, (holidayTaken.get(a.machinistId) || 0) + days);
    }

    // Direct reports count (attendance / clock hierarchy — not workflow tags)
    const directReportCount = new Map<number, number>();
    const reportNames = new Map<number, string[]>();
    for (const u of users) {
      if (!u.managerId) continue;
      const mid = Number(u.managerId);
      directReportCount.set(mid, (directReportCount.get(mid) || 0) + 1);
      const list = reportNames.get(mid) || [];
      list.push(u.fullName);
      reportNames.set(mid, list);
    }

    const toNode = (u: User): OrgTreeNode => {
      const orgRole = u.orgRoleId ? roleById.get(u.orgRoleId) : null;
      const entitlement = Number(u.holidayEntitlement ?? 33) || 33;
      const taken = holidayTaken.get(u.id) || 0;
      const isDirector =
        Boolean(orgRole?.isDirectorTier) || u.role === "director" || isDirectorTitle(u.designation);
      // Prefer job title (designation) — that is what HR edits on the profile.
      const roleName =
        (u.designation || "").trim() ||
        orgRole?.name ||
        u.role ||
        "—";
      return {
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        roleName,
        orgRoleId: u.orgRoleId,
        isDirectorTier: isDirector,
        accessTier: orgRole?.accessTier || u.role,
        reportsToUserId: u.managerId || null,
        contractedHours: Number(u.weeklyContractedHours ?? 38) || 38,
        holidayEntitlement: entitlement,
        holidayRemaining: Math.max(0, entitlement - taken),
        tagCount: directReportCount.get(u.id) || 0,
        tags: reportNames.get(u.id) || [],
        profileImage: u.profileImage || null,
        avatarPresetId: u.avatarPresetId || null,
        children: [],
      };
    };

    const nodes = users.map(toNode);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const roots: OrgTreeNode[] = [];
    const directors: OrgTreeNode[] = [];

    for (const n of nodes) {
      if (n.isDirectorTier) {
        directors.push(n);
        continue;
      }
      const parentId = n.reportsToUserId;
      if (parentId && byId.has(parentId) && !byId.get(parentId)!.isDirectorTier) {
        byId.get(parentId)!.children.push(n);
      } else {
        roots.push(n);
      }
    }

    const sortRec = (list: OrgTreeNode[]) => {
      list.sort((a, b) => a.fullName.localeCompare(b.fullName));
      for (const c of list) sortRec(c.children);
    };
    sortRec(roots);
    directors.sort((a, b) => a.fullName.localeCompare(b.fullName));

    return {
      directors,
      roots,
      roles: roles.map((r) => ({
        id: r.id,
        name: r.name,
        isDirectorTier: r.isDirectorTier,
        accessTier: r.accessTier,
        sortOrder: r.sortOrder,
      })),
      asOf: toDateStr(new Date()),
    };
  }

  /**
   * Move employee under a new manager.
   * `reportsToUserId` maps to existing `users.manager_id` (single source of truth).
   */
  static async moveEmployee(employeeId: number, reportsToUserId: number | null) {
    const userRepo = AppDataSource.getRepository(User);
    const users = await userRepo.find();
    const employee = users.find((u) => u.id === employeeId);
    if (!employee) throw new Error("Employee not found");

    if (reportsToUserId != null) {
      const manager = users.find((u) => u.id === reportsToUserId);
      if (!manager) throw new Error("Manager not found");

      const managerRole = manager.orgRoleId
        ? await AppDataSource.getRepository(OrgRole).findOne({ where: { id: manager.orgRoleId } })
        : null;
      if (
        managerRole?.isDirectorTier ||
        manager.role === "director" ||
        isDirectorTitle(manager.designation)
      ) {
        throw new Error("Directors are not valid managers in the working hierarchy");
      }

      if (this.wouldCreateCycle(users, employeeId, reportsToUserId)) {
        throw new Error("Cannot create a cycle in the reporting hierarchy");
      }
    }

    employee.managerId = (reportsToUserId ?? null) as any;
    if (reportsToUserId) {
      const mgr = users.find((u) => u.id === reportsToUserId);
      employee.managerName = mgr?.fullName || null;
    } else {
      employee.managerName = null as any;
    }
    await userRepo.save(employee);
    return { id: employee.id, reportsToUserId: employee.managerId || null };
  }

  /** Compact person card for Team Space (no holiday/tag stats required). */
  private static toTeamMember(
    u: User,
    roleById: Map<number, OrgRole>
  ): {
    id: number;
    fullName: string;
    email: string;
    roleName: string;
    jobTitle: string;
    reportsToUserId: number | null;
    profileImage: string | null;
    avatarPresetId: string | null;
    isDirectorTier: boolean;
  } {
    const orgRole = u.orgRoleId ? roleById.get(u.orgRoleId) : null;
    const jobTitle = (u.designation || "").trim() || orgRole?.name || u.role || "—";
    return {
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      roleName: jobTitle,
      jobTitle,
      reportsToUserId: u.managerId || null,
      profileImage: u.profileImage || null,
      avatarPresetId: u.avatarPresetId || null,
      isDirectorTier:
        Boolean(orgRole?.isDirectorTier) || u.role === "director" || isDirectorTitle(u.designation),
    };
  }

  /**
   * Team Space for any signed-in user:
   * - director: overview of every line-manager team + working roots
   * - manager: own direct reports
   * - member: line manager (team admin) + peers under the same manager
   */
  static async getMyTeam(userId: number) {
    const userRepo = AppDataSource.getRepository(User);
    const roleRepo = AppDataSource.getRepository(OrgRole);

    const users = await userRepo.find({
      where: { approvalStatus: In(["approved", "pending"] as any) },
      order: { fullName: "ASC" },
    });
    const roles = await roleRepo.find({ where: { isActive: true } });
    const roleById = new Map(roles.map((r) => [r.id, r]));
    const byId = new Map(users.map((u) => [u.id, u]));

    const me = byId.get(userId);
    if (!me) throw new Error("User not found");

    const toMember = (u: User) => this.toTeamMember(u, roleById);
    const meDto = toMember(me);

    const managementChain: ReturnType<typeof toMember>[] = [];
    const seen = new Set<number>([me.id]);
    let nextId = me.managerId ? Number(me.managerId) : null;
    let guard = 0;
    while (nextId && !seen.has(nextId) && guard < 20) {
      seen.add(nextId);
      const mgr = byId.get(nextId);
      if (!mgr) break;
      managementChain.push(toMember(mgr));
      nextId = mgr.managerId ? Number(mgr.managerId) : null;
      guard += 1;
    }

    const lineManager = managementChain[0] || null;
    const directReports = users.filter((u) => u.managerId === me.id).map(toMember);
    const peers = me.managerId
      ? users.filter((u) => u.managerId === me.managerId && u.id !== me.id).map(toMember)
      : [];

    const isDirector = me.role === "director" || meDto.isDirectorTier;
    const viewMode: "director" | "manager" | "member" = isDirector
      ? "director"
      : directReports.length > 0
        ? "manager"
        : "member";

    /** Every non-director who has at least one direct report = a line-manager team. */
    const managerTeams = users
      .filter((u) => {
        const orgRole = u.orgRoleId ? roleById.get(u.orgRoleId) : null;
        const isDir =
          Boolean(orgRole?.isDirectorTier) || u.role === "director" || isDirectorTitle(u.designation);
        if (isDir) return false;
        return users.some((r) => r.managerId === u.id);
      })
      .map((mgr) => ({
        manager: toMember(mgr),
        members: users.filter((u) => u.managerId === mgr.id).map(toMember),
      }));

    const phase2 = {
      leaveApprovals: { status: "planned" as const, label: "Leave approvals by line manager" },
      overtimeBlocks: { status: "planned" as const, label: "Extra hours / overtime weekly report" },
      payslips: { status: "planned" as const, label: "Payslip cards as records" },
      leaveRecords: { status: "planned" as const, label: "Leave history records" },
    };

    return {
      viewMode,
      me: meDto,
      lineManager,
      managementChain,
      directReports,
      peers,
      managerTeams: viewMode === "director" ? managerTeams : undefined,
      teamName: lineManager
        ? `${lineManager.fullName}'s team`
        : directReports.length
          ? `${me.fullName}'s team`
          : "Working hierarchy",
      phase2,
    };
  }
}
