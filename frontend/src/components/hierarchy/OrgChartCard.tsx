import React, { useRef } from "react";
import type { OrgTreeNode } from "../../api/orgTreeService";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";

const DND_TYPE = "application/x-org-employee-id";

type Props = {
  employee: OrgTreeNode;
  /** Directors are visual-only — never accept drops. */
  acceptDrops?: boolean;
  isDropTarget?: boolean;
  isDragging?: boolean;
  compact?: boolean;
  reportsToName?: string | null;
  onDragStartEmployee: (id: number) => void;
  onDragEndEmployee: () => void;
  onDragOverEmployee: (id: number) => void;
  onDropOnEmployee: (targetId: number) => void;
  onPromoteToTop?: (id: number) => void;
};

export const OrgChartCard: React.FC<Props> = ({
  employee,
  acceptDrops = true,
  isDropTarget,
  isDragging,
  compact = false,
  reportsToName,
  onDragStartEmployee,
  onDragEndEmployee,
  onDragOverEmployee,
  onDropOnEmployee,
  onPromoteToTop,
}) => {
  const ref = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={ref}
      draggable={!employee.isDirectorTier}
      onDragStart={(e) => {
        if (employee.isDirectorTier) {
          e.preventDefault();
          return;
        }
        e.dataTransfer.setData(DND_TYPE, String(employee.id));
        e.dataTransfer.effectAllowed = "move";
        onDragStartEmployee(employee.id);
      }}
      onDragEnd={() => onDragEndEmployee()}
      onDragOver={(e) => {
        if (!acceptDrops || employee.isDirectorTier) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        onDragOverEmployee(employee.id);
      }}
      onDrop={(e) => {
        if (!acceptDrops || employee.isDirectorTier) return;
        e.preventDefault();
        e.stopPropagation();
        onDropOnEmployee(employee.id);
      }}
      className={`${compact ? "w-[168px] p-2.5" : "w-[220px] p-3"} bg-white rounded-[12px] border border-gray-200/90 shadow-[0_1px_2px_rgba(16,24,40,0.04)] select-none transition-all ${
        isDragging ? "opacity-40" : ""
      } ${isDropTarget ? "ring-2 ring-[#9E0000] border-[#9E0000]" : ""} ${
        employee.isDirectorTier ? "border-dashed border-gray-300 bg-gray-50/70" : "cursor-grab active:cursor-grabbing"
      }`}
    >
      <div className={`flex items-center gap-2 ${compact ? "mb-1.5" : "mb-2"}`}>
        <EmployeeAvatar
          name={employee.fullName}
          avatarUrl={employee.profileImage}
          avatarPresetId={employee.avatarPresetId}
          size="sm"
        />
        <div className="min-w-0">
          <p className={`font-semibold text-gray-900 truncate ${compact ? "text-xs" : "text-sm"}`}>
            {employee.fullName}
          </p>
          <p className="text-[10px] text-gray-500 truncate">{employee.roleName}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1">
        <span className="bg-yellow-50 text-yellow-800 text-[9px] font-semibold px-1.5 py-0.5 rounded">
          {employee.contractedHours}h
        </span>
        <span
          className="bg-green-50 text-green-800 text-[9px] font-semibold px-1.5 py-0.5 rounded"
          title={
            employee.tags.length
              ? `Direct reports: ${employee.tags.join(", ")}`
              : "No direct reports"
          }
        >
          {employee.tagCount} {employee.tagCount === 1 ? "report" : "reports"}
        </span>
        <span
          className="bg-blue-50 text-blue-800 text-[9px] font-semibold px-1.5 py-0.5 rounded"
          title="Holiday remaining / entitlement this calendar year (approved leave deducted)"
        >
          Hol {employee.holidayRemaining}/{employee.holidayEntitlement}
        </span>
      </div>
      {employee.isDirectorTier ? (
        <p className="text-[9px] text-gray-400 mt-1.5">Director · not in approval chain</p>
      ) : reportsToName ? (
        <p className="text-[9px] text-gray-500 mt-1.5 truncate" title={`Reports to ${reportsToName}`}>
          → <span className="font-semibold text-gray-700">{reportsToName}</span>
        </p>
      ) : (
        <p className="text-[9px] text-gray-400 mt-1.5">Top of hierarchy</p>
      )}
      {!employee.isDirectorTier && employee.reportsToUserId && onPromoteToTop ? (
        <button
          type="button"
          className="mt-1 w-full text-[9.5px] font-semibold text-[#9E0000] hover:underline text-left cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            onPromoteToTop(employee.id);
          }}
        >
          Move to top
        </button>
      ) : null}
    </div>
  );
};

export { DND_TYPE };
