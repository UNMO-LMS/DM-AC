import { employeeStatusLabel, type EmployeeApprovalStatus } from "../../types/employee.types";

const STYLE: Record<string, { bg: string; text: string; dot: string; border: string }> = {
  active: { bg: "#ECFDF5", text: "#047857", dot: "#10B981", border: "#A7F3D0" },
  pending: { bg: "#FFFBEB", text: "#B45309", dot: "#F59E0B", border: "#FDE68A" },
  blocked: { bg: "#FEF2F2", text: "#DC2626", dot: "#EF4444", border: "#FECACA" },
  rejected: { bg: "#F3F4F6", text: "#4B5563", dot: "#9CA3AF", border: "#E5E7EB" },
};

export function EmployeeStatusPill({ status }: { status?: EmployeeApprovalStatus | null }) {
  const key = (status || "unknown").toLowerCase();
  const mapKey = key === "approved" ? "active" : key;
  const s = STYLE[mapKey] ?? {
    bg: "#F3F4F6",
    text: "#4B5563",
    dot: "#9CA3AF",
    border: "#E5E7EB",
  };
  const label = employeeStatusLabel(status);

  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11.5px] font-semibold whitespace-nowrap"
      style={{ background: s.bg, color: s.text, borderColor: s.border }}
    >
      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: s.dot }} />
      {label}
    </span>
  );
}
