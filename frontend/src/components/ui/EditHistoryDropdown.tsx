import React, { useState, useEffect, useRef } from "react";
import { Clock, ChevronDown, Activity as ActivityIcon } from "lucide-react";
import { api } from "../../lib/api";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";

interface HistoryEntry {
  id: number;
  recordType: string;
  recordId: number;
  action: string;
  updatedBy: string;
  updatedAt: string;
  summary?: string | null;
  avatarUrl?: string | null;
  avatarPresetId?: string | null;
}

function formatHistoryActionLabel(entry: HistoryEntry): string {
  if (entry.summary && String(entry.summary).trim()) {
    return String(entry.summary).trim();
  }
  if (entry.action === "created") return "Created this record";
  if (entry.action === "updated") return "Updated record details";
  if (entry.action === "manual_so_linked") return "Manually linked to a sales order";
  if (entry.action === "manual_so_unlinked") return "Unlinked from sales order";
  return entry.action;
}

interface EditHistoryDropdownProps {
  entityType: string;
  entityId: string | number;
  label?: string;
  variant?: "icon" | "pill" | "button";
}

export function timeAgo(dateIso: string): string {
  const date = new Date(dateIso);
  if (Number.isNaN(date.getTime())) return "";
  const diffMs = new Date().getTime() - date.getTime();
  const diffMin = Math.max(1, Math.floor(diffMs / 60000));
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffMin < 1440) return `${Math.floor(diffMin / 60)}h ago`;
  return `${Math.floor(diffMin / 1440)}d ago`;
}

export function RecordActivityList({
  entityType,
  entityId,
}: {
  entityType?: string;
  entityId?: string | number;
}) {
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!entityType || entityId == null) {
      setLoading(false);
      return;
    }
    const fetchHistory = async () => {
      setLoading(true);
      try {
        const typeStr = entityType.toLowerCase().replace(/_/g, "-");
        const res = await api.get(`/api/record-history/${typeStr}/${entityId}?limit=20`);
        if (res.data && res.data.ok && res.data.history) {
          setHistory(res.data.history);
        }
      } catch (err) {
        console.error("Failed to fetch activity history", err);
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, [entityType, entityId]);

  if (loading) {
    return (
      <div className="p-4 text-xs text-center text-gray-500 flex justify-center py-4">
        <span className="w-5 h-5 border-2 border-[#A00000] border-t-transparent rounded-full animate-spin"></span>
      </div>
    );
  }

  if (history.length === 0) {
    return (
      <div className="p-4 text-center text-gray-400 py-4 text-xs">
        No activity history recorded yet for this record.
      </div>
    );
  }

  return (
    <div className="space-y-1.5 max-h-52 overflow-y-auto custom-scrollbar p-0.5">
      {history.map((entry) => {
        const date = new Date(entry.updatedAt);
        const ago = timeAgo(entry.updatedAt);
        const userName = entry.updatedBy || "System";
        return (
          <div
            key={entry.id}
            className="py-2 px-3 rounded-xl border border-gray-100 bg-white hover:bg-gray-50 transition-colors flex items-center justify-between gap-3 shadow-xs"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <EmployeeAvatar
                name={userName}
                avatarUrl={entry.avatarUrl}
                avatarPresetId={entry.avatarPresetId}
                size="sm"
                className="!w-7 !h-7 rounded-full shrink-0 border border-gray-200 shadow-xs"
              />
              <div className="min-w-0">
                <div className="text-xs font-bold text-gray-900 truncate leading-snug">
                  {userName}
                </div>
                <div className="text-[11px] text-gray-500 font-medium leading-tight truncate">
                  {formatHistoryActionLabel(entry)}
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <span className="text-[9px] font-bold uppercase tracking-wider text-[#A00000] bg-red-50 px-1.5 py-0.5 rounded-md inline-block">
                {ago}
              </span>
              <div className="text-[10px] text-gray-400 mt-0.5">
                {date.toLocaleDateString("en-US", { month: "short", day: "numeric" })} •{" "}
                {date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export const EditHistoryDropdown: React.FC<EditHistoryDropdownProps> = ({
  entityType,
  entityId,
  label = "Activity",
  variant = "icon",
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const typeStr = entityType.toLowerCase().replace(/_/g, "-");
      const res = await api.get(`/api/record-history/${typeStr}/${entityId}?limit=15`);
      if (res.data && res.data.ok && res.data.history) {
        setHistory(res.data.history);
      }
    } catch (err) {
      console.error("Failed to fetch activity history", err);
    } finally {
      setLoading(false);
    }
  };

  const toggleDropdown = () => {
    const nextState = !isOpen;
    setIsOpen(nextState);
    if (nextState) {
      fetchHistory();
    }
  };

  return (
    <div className="relative flex items-center" ref={dropdownRef}>
      {variant === "pill" ? (
        <button
          type="button"
          onClick={toggleDropdown}
          className="flex items-center gap-1.5 shrink-0 bg-black/40 border border-gray-700/50 backdrop-blur-md rounded-full px-4 py-3 text-white text-[12px] font-bold hover:bg-black/60 transition-colors shadow-lg cursor-pointer"
          title="View Activity Timeframe"
        >
          <ActivityIcon className="w-4 h-4 text-emerald-400" />
          <span>{label}</span>
          <ChevronDown className={`w-3.5 h-3.5 text-gray-300 transition-transform ${isOpen ? "rotate-180" : ""}`} />
        </button>
      ) : variant === "button" ? (
        <button
          type="button"
          onClick={toggleDropdown}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors shadow-sm cursor-pointer"
        >
          <Clock className="w-3.5 h-3.5 text-gray-500" />
          <span>{label}</span>
          <ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform ${isOpen ? "rotate-180" : ""}`} />
        </button>
      ) : (
        <button
          type="button"
          onClick={toggleDropdown}
          className="w-8 h-8 flex items-center justify-center rounded-full bg-black/40 border border-gray-700 backdrop-blur-md shadow-lg hover:bg-black/60 transition-colors text-white cursor-pointer"
          title="View Activity History"
        >
          <Clock className="w-4 h-4 text-gray-300" />
        </button>
      )}

      {isOpen && (
        <div className="absolute top-full right-0 mt-2 w-80 bg-white rounded-2xl shadow-2xl border border-gray-100 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
          <div className="px-4 py-3 border-b border-gray-100 bg-gray-50/80 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ActivityIcon className="w-4 h-4 text-[#A00000]" />
              <div>
                <h3 className="text-xs font-bold text-gray-900">Record Activity History</h3>
                <p className="text-[10px] text-gray-500">Who created & updated this record</p>
              </div>
            </div>
          </div>
          <div className="max-h-72 overflow-y-auto custom-scrollbar p-2 space-y-1.5">
            {loading ? (
              <div className="p-4 text-sm text-center text-gray-500 flex justify-center py-6">
                <span className="w-5 h-5 border-2 border-red-500 border-t-transparent rounded-full animate-spin"></span>
              </div>
            ) : history.length === 0 ? (
              <div className="p-4 text-xs text-center text-gray-400 py-6">
                No activity history recorded yet.
              </div>
            ) : (
              history.map((entry) => {
                const date = new Date(entry.updatedAt);
                const ago = timeAgo(entry.updatedAt);
                const userName = entry.updatedBy || "System";

                return (
                  <div
                    key={entry.id}
                    className="p-2.5 rounded-xl border border-gray-100 bg-white hover:bg-gray-50 transition-colors flex items-start gap-2.5"
                  >
                    <EmployeeAvatar
                      name={userName}
                      avatarUrl={entry.avatarUrl}
                      avatarPresetId={entry.avatarPresetId}
                      size="sm"
                      className="!w-7 !h-7 rounded-full shrink-0 border border-gray-200"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[12px] font-bold text-gray-900 truncate">
                          {userName}
                        </span>
                        <span className="text-[9px] font-bold uppercase tracking-wider text-[#A00000] bg-red-50 px-1.5 py-0.5 rounded-md shrink-0">
                          {entry.action}
                        </span>
                      </div>
                      <div className="text-[11px] text-gray-600 leading-snug mt-0.5">
                        {formatHistoryActionLabel(entry)}
                      </div>
                      <div className="text-[10px] text-gray-400 flex items-center justify-between mt-1">
                        <span>{ago}</span>
                        <span>
                          {date.toLocaleDateString("en-US", { month: "short", day: "numeric" })} •{" "}
                          {date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
