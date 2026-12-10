import React from "react";
import { formatAccessRoleLabels } from "../../types/employee.types";

const PILL_STYLES: Record<string, string> = {
  Director: "bg-[#EDE9FE] text-[#6D28D9]",
  Admin: "bg-[#DBEAFE] text-[#1D4ED8]",
  Accountant: "bg-[#D1FAE5] text-[#047857]",
  Machinist: "bg-[#FEF3C7] text-[#B45309]",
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
      {labels.map((label) => (
        <span
          key={label}
          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
            PILL_STYLES[label] || "bg-gray-100 text-gray-700"
          }`}
        >
          {label}
        </span>
      ))}
    </div>
  );
};
