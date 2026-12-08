import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { ClockSessionRecord, Employee } from "../../types/employee.types";
import { formatClockTime, isoToClockTimeInput, todayInClockTz } from "../../lib/clockTime";

export type SessionModalMode = "add" | "edit" | null;

interface AttendanceSessionModalProps {
  mode: SessionModalMode;
  employees: Employee[];
  session?: ClockSessionRecord | null;
  onClose: () => void;
  onSave: (payload: {
    userId?: number;
    date: string;
    clockInAt: string;
    clockOutAt: string;
  }) => Promise<void>;
}

export const AttendanceSessionModal: React.FC<AttendanceSessionModalProps> = ({
  mode,
  employees,
  session,
  onClose,
  onSave,
}) => {
  const [userId, setUserId] = useState("");
  const [date, setDate] = useState(todayInClockTz());
  const [clockIn, setClockIn] = useState("09:00");
  const [clockOut, setClockOut] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (mode === "edit" && session) {
      setDate(session.date);
      setClockIn(isoToClockTimeInput(session.clockInAt));
      setClockOut(isoToClockTimeInput(session.clockOutAt));
    } else if (mode === "add") {
      setUserId("");
      setDate(todayInClockTz());
      setClockIn("09:00");
      setClockOut("");
    }
  }, [mode, session]);

  if (!mode) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        userId: userId ? Number(userId) : undefined,
        date,
        clockInAt: clockIn,
        clockOutAt: clockOut,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/50">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h3 className="text-lg font-bold text-gray-900">
            {mode === "add" ? "Add Clock Session" : "Edit Clock Session"}
          </h3>
          <button type="button" onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <p className="text-xs text-gray-500 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">
            Times are in UK local time (Europe/London), matching the shop-floor clock.
          </p>
          {mode === "add" && (
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Employee *</label>
              <select
                required
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="">Select employee</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Date *</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
            <p className="text-xs text-gray-500 mt-1">Use the shift start date. Night shifts cross midnight automatically.</p>
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Clock In *</label>
            <input
              type="time"
              required
              value={clockIn}
              onChange={(e) => setClockIn(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Clock Out</label>
            <input
              type="time"
              value={clockOut}
              onChange={(e) => setClockOut(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
            <p className="text-xs text-gray-500 mt-1">
              Leave blank only if the employee is still clocked in. They must clock out before another clock-in.
            </p>
          </div>
          {mode === "edit" && session && (
            <p className="text-xs text-gray-500">
              Stored: {formatClockTime(session.clockInAt)} — {formatClockTime(session.clockOutAt)}
            </p>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-[#A00000] text-white rounded-lg text-sm font-semibold hover:bg-[#8A0E1A] disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
