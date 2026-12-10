export type EmployeeRole = "director" | "admin" | "accountant" | "machinist";
export type EmployeeApprovalStatus = "pending" | "approved" | "rejected" | "blocked";

export interface Employee {
  id: number;
  fullName: string;
  email: string;
  designation?: string | null;
  role: EmployeeRole;
  approvalStatus?: EmployeeApprovalStatus;
  createdAt?: string;
  profileImage?: string | null;
  avatarPresetId?: string | null;
  alsoMachinistApprovedAt?: string | null;
  lastActivityAt?: string | null;
  assignedMachines?: Array<{
    id: number;
    name: string;
    code?: string | null;
    machineType?: string | null;
  }>;
  shiftLabel?: string | null;
  holidayEntitlement?: number | null;
  weeklyContractedHours?: number | null;
}

export interface ClockSessionRecord {
  id: number;
  userId: number;
  fullName: string;
  role: string;
  date: string;
  clockInAt: string;
  clockOutAt: string | null;
  clockOutDisplay?: string | null;
  entryType?: "attendance" | "machine_check" | string;
  clockInLocation?: string | null;
  clockInPhotoUrl?: string | null;
  clockOutLocation?: string | null;
  clockOutPhotoUrl?: string | null;
  durationMinutes: number | null;
  totalMinutes: number | null;
}

export interface EmployeeDirectoryStats {
  total: number;
  activeNow: number;
  onBreak: number;
  avgHoursToday: number;
  pendingApproval: number;
}

export function formatRole(role?: string | null, designation?: string | null): string {
  if (designation && designation.trim()) return designation.trim();
  if (!role) return "—";
  switch (role) {
    case "director":
      return "Director";
    case "admin":
      return "Admin";
    case "machinist":
      return "Machine engineer";
    case "accountant":
      return "Accountant";
    default:
      return role.charAt(0).toUpperCase() + role.slice(1);
  }
}

/** System access role labels — includes dual Admin/Director + Machinist. */
export function formatAccessRoleLabels(
  role?: string | null,
  alsoMachinistApprovedAt?: string | Date | null
): string[] {
  const labels: string[] = [];
  switch (role) {
    case "director":
      labels.push("Director");
      break;
    case "admin":
      labels.push("Admin");
      break;
    case "machinist":
      labels.push("Machinist");
      break;
    case "accountant":
      labels.push("Accountant");
      break;
    default:
      if (role) labels.push(role.charAt(0).toUpperCase() + role.slice(1));
  }
  if ((role === "admin" || role === "director") && alsoMachinistApprovedAt) {
    labels.push("Machinist");
  }
  return labels.length ? labels : ["—"];
}

export function formatAccessRoles(
  role?: string | null,
  alsoMachinistApprovedAt?: string | Date | null
): string {
  return formatAccessRoleLabels(role, alsoMachinistApprovedAt).join(" & ");
}

export function employeeStatusLabel(status?: EmployeeApprovalStatus | null): string {
  switch (status) {
    case "approved":
      return "Active";
    case "pending":
      return "Pending";
    case "blocked":
      return "Blocked";
    case "rejected":
      return "Rejected";
    default:
      return status ? String(status) : "Unknown";
  }
}

export function formatDuration(minutes: number | null | undefined): string {
  if (minutes == null || minutes < 0) return "—";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${m}m`;
}

export { formatClockTime } from "../lib/clockTime";

export function timeAgo(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days} day${days > 1 ? "s" : ""} ago`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
