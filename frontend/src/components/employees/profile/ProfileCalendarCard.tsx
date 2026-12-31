import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import {
  format,
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameMonth,
  isToday,
} from "date-fns";
import { employeeDetailService } from "../../../api/employeeDetailService";
import type {
  AttendanceCalendarDayStatus,
  EmployeeAttendanceCalendar,
} from "../../../types/employeeDetail.types";

const DAY_STATUS_CLASS: Record<AttendanceCalendarDayStatus, string> = {
  present: "bg-[#DCFCE7] text-[#166534] font-semibold",
  leave: "bg-[#FEF3C7] text-[#92400E] font-semibold",
  absent: "text-[#0F172A] font-medium hover:bg-[#F1F5F9]",
  weekend: "text-[#94A3B8]",
  none: "text-[#0F172A] font-medium hover:bg-[#F1F5F9]",
};

export const ProfileCalendarCard: React.FC<{ employeeId: string; refreshKey?: number }> = ({
  employeeId,
  refreshKey = 0,
}) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [calendar, setCalendar] = useState<EmployeeAttendanceCalendar | null>(null);
  const [loading, setLoading] = useState(true);

  const monthKey = format(currentDate, "yyyy-MM");

  useEffect(() => {
    let active = true;
    setLoading(true);
    employeeDetailService
      .getAttendanceCalendar(employeeId, monthKey)
      .then((data) => {
        if (active) setCalendar(data);
      })
      .catch(() => {
        if (active) setCalendar(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [employeeId, monthKey, refreshKey]);

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(monthStart);

  const startDate = new Date(monthStart);
  startDate.setDate(startDate.getDate() - startDate.getDay());

  const endDate = new Date(monthEnd);
  endDate.setDate(endDate.getDate() + (6 - endDate.getDay()));

  const days = eachDayOfInterval({ start: startDate, end: endDate });

  const presentCount = calendar?.presentCount ?? 0;
  const leaveCount = calendar?.leaveCount ?? 0;
  const absentCount = calendar?.absentCount ?? 0;

  const getCellClass = (day: Date) => {
    if (!isSameMonth(day, monthStart)) return "text-[#94A3B8]";
    if (isToday(day)) return "bg-[#990F0F] text-white font-bold shadow-sm";
    const ymd = format(day, "yyyy-MM-dd");
    const status = calendar?.days?.[ymd] ?? "none";
    return DAY_STATUS_CLASS[status];
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
      className="bg-white rounded-[16px] border border-[#E2E8F0] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between h-full"
    >
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[16px] font-bold text-[#0F172A]">
            {format(currentDate, "MMMM yyyy")}
          </h3>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setCurrentDate((d) => subMonths(d, 1))}
              className="flex h-7 w-7 items-center justify-center rounded-[7px] border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentDate((d) => addMonths(d, 1))}
              className="flex h-7 w-7 items-center justify-center rounded-[7px] border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
              aria-label="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 text-center mb-2">
          {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
            <div key={i} className="text-[11.5px] font-semibold text-[#334155] py-1">
              {d}
            </div>
          ))}
        </div>

        <div className="relative grid grid-cols-7 text-center gap-y-1.5 min-h-[210px]">
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/70 z-10 rounded-lg">
              <Loader2 className="w-5 h-5 animate-spin text-[#94A3B8]" />
            </div>
          )}
          {days.map((day, i) => {
            const ymd = format(day, "yyyy-MM-dd");
            const status = isSameMonth(day, monthStart) ? calendar?.days?.[ymd] : undefined;
            return (
              <div key={i} className="flex justify-center items-center h-8">
                <span
                  title={status && status !== "none" ? `${ymd}: ${status}` : undefined}
                  className={`w-8 h-7 flex items-center justify-center text-[12.5px] rounded-[6px] transition-colors ${getCellClass(day)}`}
                >
                  {day.getDate()}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Summary Footer */}
      <div className="grid grid-cols-3 gap-2 pt-4 mt-4 border-t border-[#E2E8F0]/80">
        <div>
          <p className="text-[11px] font-medium text-[#64748B]">Present</p>
          <p className="text-[15px] font-bold text-[#15803D] leading-tight mt-0.5">{presentCount}</p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-[#64748B]">Leave</p>
          <p className="text-[15px] font-bold text-[#0F172A] leading-tight mt-0.5">{leaveCount}</p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-[#64748B]">Absent</p>
          <p className="text-[15px] font-bold text-[#990F0F] leading-tight mt-0.5">{absentCount}</p>
        </div>
      </div>
    </motion.div>
  );
};
