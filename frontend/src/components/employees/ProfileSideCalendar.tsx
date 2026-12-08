import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import {
  format,
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameMonth,
} from "date-fns";
import { employeeDetailService } from "../../api/employeeDetailService";
import type { AttendanceCalendarDayStatus, EmployeeAttendanceCalendar } from "../../types/employeeDetail.types";

const DAY_STATUS_CLASS: Record<AttendanceCalendarDayStatus, string> = {
  present: "bg-[#D1FAE5] text-gray-800 font-bold",
  leave: "bg-[#A00000] text-white font-bold",
  absent: "bg-gray-100 text-gray-700 font-bold",
  weekend: "text-gray-400",
  none: "text-gray-700 hover:bg-gray-50",
};

export function ProfileSideCalendar({ employeeId }: { employeeId: string }) {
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
  }, [employeeId, monthKey]);

  const nextMonth = () => setCurrentDate(addMonths(currentDate, 1));
  const prevMonth = () => setCurrentDate(subMonths(currentDate, 1));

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

  const cellClass = (day: Date) => {
    if (!isSameMonth(day, monthStart)) return "text-gray-300";
    const ymd = format(day, "yyyy-MM-dd");
    const status = calendar?.days?.[ymd] ?? "none";
    return DAY_STATUS_CLASS[status];
  };

  return (
    <div className="bg-white rounded-[12px] p-5 shadow-[0px_2px_8px_rgba(0,0,0,0.04)] border border-gray-100">
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-semibold text-[16px] text-gray-900">{format(currentDate, "MMMM yyyy")}</h3>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={prevMonth}
            className="p-1 rounded bg-gray-50 hover:bg-gray-100 text-gray-600"
            aria-label="Previous month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={nextMonth}
            className="p-1 rounded bg-gray-50 hover:bg-gray-100 text-gray-600"
            aria-label="Next month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 text-center mb-2">
        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
          <div key={i} className="text-xs font-medium text-gray-400 py-1">{d}</div>
        ))}
      </div>

      <div className="relative grid grid-cols-7 text-center gap-y-2 gap-x-1 mb-6 min-h-[220px]">
        {loading ? (
          <div className="absolute inset-0 flex items-center justify-center bg-white/60 z-10">
            <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
          </div>
        ) : null}
        {days.map((day, i) => (
          <div key={i} className="flex justify-center items-center h-8">
            <span
              className={`w-7 h-7 flex items-center justify-center text-[13px] rounded-md ${cellClass(day)}`}
            >
              {day.getDate()}
            </span>
          </div>
        ))}
      </div>

      <div className="flex justify-between items-center pt-4 border-t border-gray-100">
        <div className="flex items-center gap-2 border-l-[3px] border-[#6EE7B7] pl-2">
          <div className="flex flex-col">
            <span className="text-[10px] text-gray-400 font-medium uppercase">Present</span>
            <span className="text-lg font-bold leading-none text-gray-800">{presentCount}</span>
          </div>
        </div>
        <div className="flex items-center gap-2 border-l-[3px] border-[#A00000] pl-2">
          <div className="flex flex-col">
            <span className="text-[10px] text-gray-400 font-medium uppercase">Leave</span>
            <span className="text-lg font-bold leading-none text-gray-800">{leaveCount}</span>
          </div>
        </div>
        <div className="flex items-center gap-2 border-l-[3px] border-gray-300 pl-2">
          <div className="flex flex-col">
            <span className="text-[10px] text-gray-400 font-medium uppercase">Absent</span>
            <span className="text-lg font-bold leading-none text-gray-800">{absentCount}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
