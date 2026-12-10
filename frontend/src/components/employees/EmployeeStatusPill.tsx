import { employeeStatusLabel, type EmployeeApprovalStatus } from "../../types/employee.types";

const STYLE: Record<string, { bg: string; text: string; dot: string }> = {
  active: { bg: "#ECFDF5", text: "#059669", dot: "#10B981" },
  pending: { bg: "#FFFBEB", text: "#D97706", dot: "#F59E0B" },
  blocked: { bg: "#FEF2F2", text: "#DC2626", dot: "#EF4444" },
  rejected: { bg: "#F3F4F6", text: "#6B7280", dot: "#9CA3AF" },
};

export function EmployeeStatusPill({ status }: { status?: EmployeeApprovalStatus | null }) {
  const key = (status || "unknown").toLowerCase();
  const mapKey = key === "approved" ? "active" : key;
  const s = STYLE[mapKey] ?? { bg: "#F3F4F6", text: "#6B7280", dot: "#9CA3AF" };
  const label = employeeStatusLabel(status);

  return (
    <span
      className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold"
      style={{ background: s.bg, color: s.text }}
    >
      <span className="w-2 h-2 rounded-full" style={{ background: s.dot }} />
      {label}
    </span>
  );
}
