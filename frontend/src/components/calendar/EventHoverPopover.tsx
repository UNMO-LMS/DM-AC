import type { CalendarEvent } from "../../types/calendar.types";
import { layerColor } from "../../lib/calendarTheme";
import { formatTimeRange } from "../../lib/calendarUtils";
import { normalizeEntityImageUrl } from "../shared/EntityAvatar";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import {
  MapPin,
  Video,
  User,
  ExternalLink,
  Calendar,
  CheckCircle2,
  XCircle,
} from "lucide-react";

interface Props {
  event: CalendarEvent;
  anchor: DOMRect;
  onEdit: () => void;
  onComplete: () => void;
  onDelete?: () => void;
  onClose: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  readOnly?: boolean;
}

export function EventHoverPopover({
  event,
  anchor,
  onEdit,
  onComplete,
  onDelete,
  onClose: _onClose,
  onMouseEnter,
  onMouseLeave,
  readOnly = false,
}: Props) {
  const isLinked = Boolean(event.linkedEntityType || event.linkedPO);
  const colors = layerColor(event.type, Boolean(event.linkedPO));

  // Calculate smart popover positioning
  const top = Math.min(anchor.top - 8, window.innerHeight - 340);
  const left = Math.min(Math.max(8, anchor.left), window.innerWidth - 320);

  // Determine category badge text — reminders stay reminders (not tasks / entity labels)
  const isReminder = event.type === "reminder";
  let categoryLabel = event.type.charAt(0).toUpperCase() + event.type.slice(1);
  if (isReminder) {
    categoryLabel = "Reminder";
  } else if (event.linkedEntityType === "purchase_order" || event.linkedPO) {
    categoryLabel = "Purchase Order";
  } else if (event.linkedEntityType === "sales_order") {
    categoryLabel = "Sales Order";
  } else if (event.linkedEntityType === "quotation") {
    categoryLabel = "Quotation";
  } else if (event.linkedEntityType === "job") {
    categoryLabel = "Production Job";
  }

  // Priority color maps
  const priorityColors: Record<string, { bg: string; text: string; border: string }> = {
    low: { bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-100" },
    medium: { bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-100" },
    high: { bg: "bg-rose-50", text: "text-rose-700", border: "border-rose-100" },
    urgent: { bg: "bg-red-50", text: "text-red-700", border: "border-red-200" },
  };

  const prio = event.priority?.toLowerCase() || "low";
  const prioStyle = priorityColors[prio] || priorityColors.low;

  // Reminders are date notices — do not surface Draft / Pending / priority chips
  const displayStatus = isReminder ? null : event.statusOverride || event.status;
  const showPriority = !isReminder && Boolean(event.priority);
  const statusColors: Record<string, { bg: string; text: string; border: string }> = {
    scheduled: { bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-100" },
    in_progress: { bg: "bg-indigo-50", text: "text-indigo-700", border: "border-indigo-100" },
    completed: { bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-100" },
    finished: { bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-100" },
    approved: { bg: "bg-teal-50", text: "text-teal-700", border: "border-teal-100" },
    pending: { bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-100" },
    overdue: { bg: "bg-rose-50", text: "text-rose-700", border: "border-rose-100" },
    cancelled: { bg: "bg-slate-50", text: "text-slate-700", border: "border-slate-100" },
    draft: { bg: "bg-slate-100", text: "text-slate-700", border: "border-slate-200" },
    expired: { bg: "bg-rose-100", text: "text-rose-700", border: "border-rose-200" },
    issued: { bg: "bg-indigo-50", text: "text-indigo-700", border: "border-indigo-100" },
  };

  const stat = displayStatus?.toLowerCase() || "scheduled";
  const statStyle = statusColors[stat] || { bg: "bg-gray-50", text: "text-gray-700", border: "border-gray-100" };

  return (
    <div
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className="fixed z-50 w-80 bg-white/95 backdrop-blur-md rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.12)] border border-[#E2E8F0] p-5 space-y-4 pointer-events-auto transition-all duration-200"
      style={{ top, left }}
    >
      {/* Top Header Row */}
      <div className="flex items-center gap-2 flex-wrap">
        <span
          className="text-[10px] font-extrabold uppercase tracking-widest px-2.5 py-1 rounded-md bg-gray-50 border border-gray-100 transition-colors"
          style={{ color: colors.main, borderColor: colors.tint }}
        >
          {categoryLabel}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          {displayStatus && (
            <span className={`text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md border ${statStyle.bg} ${statStyle.text} ${statStyle.border}`}>
              {displayStatus}
            </span>
          )}
          {showPriority && (
            <span className={`text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md border ${prioStyle.bg} ${prioStyle.text} ${prioStyle.border}`}>
              {event.priority}
            </span>
          )}
        </div>
      </div>

      {/* Title */}
      <div>
        <h4 className="text-base font-bold text-[#1E293B] tracking-tight leading-snug">
          {event.title}
        </h4>
        <div className="flex items-center gap-1.5 text-xs text-[#64748B] mt-1.5 font-medium">
          <Calendar className="w-3.5 h-3.5 shrink-0" />
          <span>{formatTimeRange(event)}</span>
        </div>
      </div>

      {/* Quantity expected indicator */}
      {event.quantity !== undefined && event.quantity !== null && (
        <div className="flex items-center gap-2 text-xs font-semibold text-[#1E293B] bg-blue-50/30 border border-blue-100/50 px-3 py-2 rounded-xl">
          <span className="text-[#3B82F6] shrink-0 font-bold">📦 Qty Expected:</span>
          <span className="text-[#1D4ED8] font-extrabold">{event.quantity} units</span>
        </div>
      )}

      {/* Locations & Meet Links */}
      {(() => {
        const activeLocation = event.location || event.raw?.location || undefined;
        const activeVideoLink = event.videoLink || event.raw?.videoLink || undefined;

        if (!activeLocation && !activeVideoLink) return null;

        return (
          <div className="space-y-1.5 pt-1">
            {activeLocation && (
              <div className="flex items-center gap-2 text-xs text-[#475569] font-medium">
                <MapPin className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                <span className="truncate">{activeLocation}</span>
              </div>
            )}
            {activeVideoLink && (
              <a
                href={activeVideoLink}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-xs text-[#A00000] hover:underline font-bold transition-all"
              >
                <Video className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Join Video Meeting</span>
              </a>
            )}
          </div>
        );
      })()}

      {/* Description / Content Body */}
      {event.description && (
        <div className="text-xs text-[#475569] bg-slate-50/50 border border-slate-100/60 p-3 rounded-xl whitespace-pre-line leading-relaxed max-h-[100px] overflow-y-auto font-medium">
          {event.description}
        </div>
      )}

      {/* Assignee OR Customer block */}
      {!isLinked ? (
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-full overflow-hidden shrink-0">
              {event.assignedUser ? (
                <EmployeeAvatar
                  name={event.assignedUser.fullName}
                  avatarUrl={event.assignedUser.profileImage ? normalizeEntityImageUrl(event.assignedUser.profileImage) : undefined}
                  avatarPresetId={event.assignedUser.avatarPresetId}
                  size="sm"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center">
                  <User className="w-3.5 h-3.5 text-slate-500" />
                </div>
              )}
            </div>
            <div>
              <p className="text-[11px] text-[#94A3B8] font-bold uppercase tracking-wider">
                {event.type === "absence" ? "Employee" : "Assignee"}
              </p>
              <p className="text-xs font-bold text-[#1E293B]">{event.assignedUser?.fullName || "Unassigned"}</p>
            </div>
          </div>
          {event.type === "absence" && event.approvedByName ? (
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-100 px-3 py-2 rounded-xl">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Approved by {event.approvedByName}</span>
            </div>
          ) : null}
        </div>
      ) : event.customerName ? (
        <div className="flex items-center gap-2.5 pt-1">
          <div className="w-7 h-7 rounded-full bg-indigo-100 border border-indigo-200 flex items-center justify-center shrink-0">
            <span className="text-[10px] font-extrabold text-indigo-700">
              {event.customerName.substring(0, 2).toUpperCase()}
            </span>
          </div>
          <div>
            <p className="text-[11px] text-[#94A3B8] font-bold uppercase tracking-wider">Customer</p>
            <p className="text-xs font-bold text-[#1E293B]">{event.customerName}</p>
          </div>
        </div>
      ) : null}

      {/* Footer / Interactive Actions */}
      {!readOnly && (
        <div className="pt-3 border-t border-[#F1F5F9]">
          {isLinked ? (
            <div
              onClick={onEdit}
              className="flex items-center justify-between text-[#A00000] font-bold text-xs hover:underline cursor-pointer transition-all"
            >
              <span>Click to open order details</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </div>
          ) : (
            <div className="flex gap-2.5">
              {!event.isCompleted && (
                <button
                  type="button"
                  onClick={onEdit}
                  className="flex-1 bg-[#A00000] hover:bg-[#8A0000] text-white py-2 px-3 rounded-lg text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5"
                >
                  Edit Details
                </button>
              )}
              {(event.type === "absence" || event.machinistAbsenceId) && onDelete ? (
                <button
                  type="button"
                  onClick={onDelete}
                  className="flex-1 bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                >
                  <XCircle className="w-3.5 h-3.5 text-red-600" />
                  Cancel Leave
                </button>
              ) : null}
              {event.type !== "absence" && !event.machinistAbsenceId && !event.isCompleted && (
                <button
                  type="button"
                  onClick={onComplete}
                  className="flex-1 bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-[#475569] hover:text-[#1E293B] py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  Complete
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
export default EventHoverPopover;
