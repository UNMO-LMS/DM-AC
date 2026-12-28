import React from "react";
import { formatAccessRoleLabels } from "../../types/employee.types";

const PILL_STYLES: Record<string, { bg: string; text: string; dot: string; border: string }> = {
  Director: {
    bg: "#F5F3FF",
    text: "#6D28D9",
    dot: "#7C3AED",
    border: "#DDD6FE",
  },
  Admin: {
    bg: "#EFF6FF",
    text: "#1D4ED8",
    dot: "#2563EB",
    border: "#BFDBFE",
  },
  Accountant: {
    bg: "#ECFDF5",
    text: "#047857",
    dot: "#10B981",
    border: "#A7F3D0",
  },
  Machinist: {
    bg: "#FFFBEB",
    text: "#B45309",
    dot: "#D97706",
    border: "#FDE68A",
  },
};

const FALLBACK_STYLE = {
  bg: "#F3F4F6",
  text: "#374151",
  dot: "#6B7280",
  border: "#E5E7EB",
};

interface Props {
  role?: string | null;
  alsoMachinistApprovedAt?: string | Date | null;
  className?: string;
}

/** Shows one or more system-access role pills (e.g. Admin + Machinist). */
export const EmployeeRolePills: React.FC<Props> = ({
  role,
  alsoMachinistApprovedAt,
  className = "",
}) => {
  const labels = formatAccessRoleLabels(role, alsoMachinistApprovedAt);
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      {labels.map((label) => {
        const s = PILL_STYLES[label] ?? FALLBACK_STYLE;
        return (
          <span
            key={label}
            style={{ background: s.bg, color: s.text, borderColor: s.border }}
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11.5px] font-semibold whitespace-nowrap"
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ background: s.dot }}
            />
            {label}
          </span>
        );
      })}
    </div>
  );
};
