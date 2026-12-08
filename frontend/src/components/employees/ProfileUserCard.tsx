import type { ReactNode } from "react";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import { formatAccessRoles } from "../../types/employee.types";
import { Pencil } from "lucide-react";

interface ProfileUserCardProps {
  detail: any;
  isActive: boolean;
  isClockedIn: boolean;
  canDeleteTarget: boolean;
  showEditButton: boolean;
  canEditOtherProfile: boolean;
  canEditOwnProfile: boolean;
  onEdit: () => void;
  onDelete: () => void;
  isSelf: boolean;
  breakMinutesDraft: string;
  setBreakMinutesDraft: (val: string) => void;
  editingBreak: boolean;
  setEditingBreak: (val: boolean) => void;
  savingBreak: boolean;
  handleSaveBreakMinutes: () => void;
  canEditBreak: boolean;
}

function formatRoleName(role?: string | null) {
  if (!role) return "—";
  switch (role) {
    case "director":
      return "Director";
    case "admin":
      return "Admin";
    case "accountant":
      return "Accountant";
    case "machinist":
      return "Machine engineer";
    default:
      return role.charAt(0).toUpperCase() + role.slice(1);
  }
}

function InfoRow({ label, value, valueColor = "text-gray-900" }: { label: string; value: ReactNode, valueColor?: string }) {
  return (
    <div className="flex justify-between items-center py-2.5">
      <span className="text-[13px] text-gray-500 font-medium">{label}</span>
      <span className={`text-[13px] font-semibold ${valueColor}`}>{value}</span>
    </div>
  );
}

export function ProfileUserCard({
  detail,
  isActive,
  isClockedIn,
  showEditButton,
  onEdit,
}: ProfileUserCardProps) {
  return (
    <div className="bg-white rounded-[16px] p-6 shadow-[0px_2px_8px_rgba(0,0,0,0.04)] border border-gray-100 flex flex-col relative">
      <div className="absolute top-4 right-4 flex items-center gap-1">
        {showEditButton && (
          <button 
            onClick={onEdit}
            className="p-2 text-[#A00000] hover:bg-red-50 rounded-full transition-colors"
            title="Edit Profile"
          >
            <Pencil className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex flex-col items-center mt-2 mb-6">
        <div className="mb-4">
          <EmployeeAvatar
            avatarUrl={detail.avatarUrl}
            avatarPresetId={detail.avatarPresetId}
            name={detail.name}
            size="xl"

          />
        </div>
        <h2 className="text-[20px] font-bold text-gray-900 leading-tight">{detail.name}</h2>
        <p className="text-[13px] text-gray-500 mt-1">{formatRoleName(detail.role) || detail.jobTitle}</p>
        
        <div className="flex items-center gap-3 mt-4">
          <span className="px-3 py-1 bg-gray-100 text-gray-700 text-[12px] font-bold rounded-full">
            {detail.employeeCode || "EMP-0000"}
          </span>
          <span className={`px-3 py-1 text-[12px] font-bold rounded-full ${isActive ? "bg-green-50 text-green-600" : "bg-gray-100 text-gray-600"}`}>
            {isActive ? "Active" : detail.status.replace("_", " ")}
          </span>
        </div>
      </div>

      <div className="space-y-1">
        <InfoRow label="Job Title" value={detail.jobTitle || detail.department || "—"} valueColor="text-[#A00000]" />
        <InfoRow 
          label="System Role" 
          value={
            detail.role 
              ? formatAccessRoles(detail.role, detail.alsoMachinistApproved ? "1" : null)
              : "—"
          } 
          valueColor="text-[#A00000]" 
        />
        <InfoRow 
          label="Team" 
          value={
            detail.team
              ? detail.teamRole === "lead" ? `${detail.team} (leads)` : detail.team
              : "—"
          } 
          valueColor="text-[#A00000]" 
        />
        <InfoRow 
          label="Reporting Manager" 
          value={detail.managerName || "—"} 
          valueColor="text-[#A00000]" 
        />
        <InfoRow label="Joined" value={detail.joinedDate || "—"} valueColor="text-[#A00000]" />
        <InfoRow 
          label="Clock Status" 
          value={isClockedIn ? "Clocked in" : "Not clocked in"} 
          valueColor="text-[#A00000]" 
        />
        <InfoRow 
          label="Break Time" 
          value={`${Number(detail.breakMinutes || 0)} min`} 
          valueColor="text-[#A00000]" 
        />
      </div>
    </div>
  );
}
