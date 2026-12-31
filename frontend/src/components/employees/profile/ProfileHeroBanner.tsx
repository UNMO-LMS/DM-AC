import React from "react";
import { motion } from "framer-motion";
import { LogIn, LogOut, Pencil, Trash2, Loader2 } from "lucide-react";
import { EmployeeAvatar } from "../../shared/EmployeeAvatar";

function formatRoleBadge(role?: string | null): string {
  if (!role) return "User";
  switch (role) {
    case "director":
      return "Director";
    case "admin":
      return "Admin";
    case "accountant":
      return "Accountant";
    case "machinist":
      return "Machinist";
    default:
      return role.charAt(0).toUpperCase() + role.slice(1);
  }
}

interface ProfileHeroBannerProps {
  detail: any;
  isActive: boolean;
  isClockedIn: boolean;
  activeDeviceLabel?: string | null;
  showEditButton: boolean;
  canClockToggle?: boolean;
  clockBusy?: boolean;
  canDeleteTarget?: boolean;
  onClockToggle?: () => void;
  onEdit: () => void;
  onDelete?: () => void;
}

export const ProfileHeroBanner: React.FC<ProfileHeroBannerProps> = ({
  detail,
  isActive,
  isClockedIn,
  activeDeviceLabel,
  showEditButton,
  canClockToggle = false,
  clockBusy = false,
  canDeleteTarget = false,
  onClockToggle,
  onEdit,
  onDelete,
}) => {
  const showGreenDot = isClockedIn;
  const statusLabel = isClockedIn
    ? "Active"
    : isActive
      ? "Inactive"
      : (detail.status || "Inactive").replace("_", " ");
  const teamDisplay = detail.team
    ? detail.teamRole === "lead"
      ? `${detail.team} (Lead)`
      : detail.team
    : "—";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="relative overflow-hidden rounded-[16px] bg-gradient-to-r from-[#8E0000] via-[#890000] to-[#7D0000] px-6 py-5 text-white shadow-[0_4px_16px_rgba(139,0,0,0.14)]"
    >
      {/* Top row: Avatar + Identity + Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="relative shrink-0">
            <div className="rounded-full ring-[2.5px] ring-white/25 overflow-hidden bg-white">
              <EmployeeAvatar
                avatarUrl={detail.avatarUrl}
                avatarPresetId={detail.avatarPresetId}
                name={detail.name}
                size="lg"
              />
            </div>
            <span
              className={`absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-[#8E0000] transition-colors ${
                showGreenDot ? "bg-[#22C55E]" : "bg-[#94A3B8]"
              }`}
              title={showGreenDot ? "Clocked in" : "Not clocked in"}
            />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[20px] sm:text-[22px] font-bold tracking-[-0.02em] leading-tight truncate">
                {detail.name}
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    showGreenDot ? "bg-[#4ADE80]" : "bg-white/75"
                  }`}
                />
                {statusLabel}
              </span>
              <span className="inline-flex items-center rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#7A0000]">
                {formatRoleBadge(detail.role)}
              </span>
            </div>
            <p className="text-[13px] text-white/85 mt-0.5 truncate">
              {detail.jobTitle || detail.department || "Employee"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Clock Status Pill */}
          <div className="inline-flex items-center gap-2 h-[36px] rounded-[8px] bg-black/15 border border-white/20 px-3.5 text-[12.5px]">
            <span className="text-white/80 font-medium">Clock Status</span>
            <span className={`font-semibold ${isClockedIn ? "text-[#4ADE80]" : "text-white"}`}>
              {isClockedIn ? "Clocked in" : "Not clocked in"}
            </span>
          </div>

          {/* Clock In / Out button */}
          {canClockToggle && onClockToggle && (
            <button
              type="button"
              disabled={clockBusy}
              onClick={onClockToggle}
              className="inline-flex items-center gap-1.5 h-[36px] rounded-[8px] bg-white px-4 text-[12.5px] font-semibold text-[#8B0000] hover:bg-white/95 active:scale-[0.98] transition-all disabled:opacity-70 cursor-pointer shadow-sm"
            >
              {clockBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : isClockedIn ? (
                <LogOut className="w-3.5 h-3.5" />
              ) : (
                <LogIn className="w-3.5 h-3.5" />
              )}
              <span>{isClockedIn ? "Clock Out" : "Clock In"}</span>
            </button>
          )}

          {/* Edit button */}
          {showEditButton && (
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1.5 h-[36px] rounded-[8px] bg-black/15 hover:bg-black/25 border border-white/20 px-4 text-[12.5px] font-semibold text-white transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
          )}

          {/* Delete button for privileged viewers on other profiles */}
          {canDeleteTarget && onDelete && (
            <button
              type="button"
              onClick={onDelete}
              title="Delete employee"
              aria-label="Delete employee"
              className="inline-flex items-center justify-center h-[36px] w-[36px] rounded-[8px] bg-black/15 hover:bg-black/30 border border-white/20 text-white/90 hover:text-white transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Bottom row: 4 Metadata Columns */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4 pt-3.5 border-t border-white/15">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-white/70">Team</p>
          <p className="text-[12.5px] font-semibold text-white mt-0.5 truncate">{teamDisplay}</p>
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-white/70">Reporting Manager</p>
          <p className="text-[12.5px] font-semibold text-white mt-0.5 truncate">
            {detail.managerName || "—"}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-white/70">Joined</p>
          <p className="text-[12.5px] font-semibold text-white mt-0.5 truncate">
            {detail.joinedDate || "—"}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-white/70">Active Device</p>
          <p className="text-[12.5px] font-semibold text-white mt-0.5 flex items-center gap-1.5 truncate">
            {activeDeviceLabel ? (
              <>
                <span className="h-1.5 w-1.5 rounded-full bg-[#4ADE80] shrink-0" />
                <span className="truncate">{activeDeviceLabel}</span>
              </>
            ) : (
              <span className="text-white/75 font-medium">No active device</span>
            )}
          </p>
        </div>
      </div>
    </motion.div>
  );
};
