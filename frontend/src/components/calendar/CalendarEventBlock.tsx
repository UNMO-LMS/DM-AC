import { Check, User } from "lucide-react";
import type { CalendarEvent } from "../../types/calendar.types";
import { layerColor } from "../../lib/calendarTheme";
import { formatTimeRange } from "../../lib/calendarUtils";
import { normalizeEntityImageUrl } from "../shared/EntityAvatar";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";

interface Props {
  event: CalendarEvent;
  variant: "block" | "pill";
  style?: React.CSSProperties;
  className?: string;
  onClick?: (e: React.MouseEvent) => void;
  onMouseEnter?: (e: React.MouseEvent) => void;
  onMouseLeave?: (e: React.MouseEvent) => void;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
}

export function CalendarEventBlock({
  event,
  variant,
  style,
  className = "",
  onClick,
  onMouseEnter,
  onMouseLeave,
  draggable,
  onDragStart,
}: Props) {
  const colors = layerColor(event.type, Boolean(event.linkedPO));
  const completed = event.isCompleted || event.status === "completed";
  const overdue = event.status === "overdue";

  const titleClass = completed ? "line-through opacity-60" : "";

  if (variant === "pill") {
    return (
      <button
        type="button"
        onClick={onClick}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        className={`cal-block flex items-center gap-1.5 px-2 py-1 rounded-lg w-full min-w-0 overflow-hidden text-left hover:bg-gray-50 border border-gray-100 transition-colors shadow-[0_1px_2px_rgba(0,0,0,0.02)] ${className}`}
        style={{ "--tone": colors.main, borderLeft: `3px solid ${colors.main}`, ...style } as React.CSSProperties}
      >
        <div className="flex flex-col min-w-0 flex-1">
          <span className="text-[9px] font-bold tracking-wider uppercase" style={{ color: colors.main }}>
            {event.type === "reminder" ? "reminder" : event.type}
          </span>
          <span className={`text-[10px] font-bold text-gray-900 truncate mt-0.5 ${titleClass}`}>
            {event.linkedPO ? `${event.linkedPO.itemName || event.title}` : event.title}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {event.assignedUser ? (
            <div className="w-4.5 h-4.5 rounded-full overflow-hidden shrink-0">
              <EmployeeAvatar
                name={event.assignedUser.fullName}
                avatarUrl={event.assignedUser.profileImage ? normalizeEntityImageUrl(event.assignedUser.profileImage) : undefined}
                avatarPresetId={event.assignedUser.avatarPresetId}
                size="xs"
              />
            </div>
          ) : event.customerName ? (
            <div className="w-4.5 h-4.5 rounded-full bg-indigo-100 border border-indigo-200 flex items-center justify-center shrink-0">
              <span className="text-[7px] font-extrabold text-indigo-700">
                {event.customerName.substring(0, 2).toUpperCase()}
              </span>
            </div>
          ) : (
            <User className="w-3 h-3 text-gray-300" />
          )}
          {completed && <Check className="w-3.5 h-3.5 text-green-500" />}
        </div>
      </button>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      draggable={draggable}
      onDragStart={onDragStart}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onKeyDown={(e) => e.key === "Enter" && onClick?.(e as unknown as React.MouseEvent)}
      className={`cal-block absolute rounded-xl px-3 py-2 shadow-sm hover:shadow-md transition-all cursor-pointer border border-[#EEEEEF] bg-white ${className} ${
        completed ? "opacity-60" : ""
      } ${overdue ? "ring-2 ring-red-500" : ""}`}
      style={{
        "--tone": colors.main,
        borderLeft: `4px solid ${colors.main}`,
        ...style,
      } as React.CSSProperties}
    >
      <div className="flex flex-col h-full justify-between">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: colors.main }}>
              {event.type === "event" && event.linkedPO ? "Supply" : event.type}
            </span>
            {completed && <Check className="w-3 h-3 text-green-500" />}
          </div>
          <p className={`text-[11px] font-bold text-gray-900 truncate mt-0.5 ${titleClass}`}>
            {event.title}
          </p>
        </div>

        <div className="flex items-center justify-between mt-1 pt-1 border-t border-gray-50">
          <p className="text-[9px] text-gray-400 font-medium truncate">{formatTimeRange(event)}</p>
          {event.assignedUser ? (
            <div className="w-5.5 h-5.5 rounded-full overflow-hidden shrink-0">
              <EmployeeAvatar
                name={event.assignedUser.fullName}
                avatarUrl={event.assignedUser.profileImage ? normalizeEntityImageUrl(event.assignedUser.profileImage) : undefined}
                avatarPresetId={event.assignedUser.avatarPresetId}
                size="xs"
              />
            </div>
          ) : event.customerName ? (
            <div className="w-5.5 h-5.5 rounded-full bg-indigo-100 border border-indigo-200 flex items-center justify-center shrink-0">
              <span className="text-[8px] font-extrabold text-indigo-700">
                {event.customerName.substring(0, 2).toUpperCase()}
              </span>
            </div>
          ) : (
            <User className="w-3 h-3 text-gray-300" />
          )}
        </div>
      </div>
    </div>
  );
}
export default CalendarEventBlock;
