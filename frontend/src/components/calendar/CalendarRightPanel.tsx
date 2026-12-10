import React, { useEffect, useState } from "react";
import { X, Search, Calendar, Activity, CheckSquare } from "lucide-react";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import { api } from "../../lib/api";
import type { CalendarEvent } from "../../types/calendar.types";
import { isSameDay, eventOccursOnDay } from "../../lib/calendarUtils";
import { layerColor } from "../../lib/calendarTheme";
import { resolveNotificationHref } from "../../lib/notificationHref";

interface Props {
  selectedDate: Date;
  events: CalendarEvent[];
  allEvents: CalendarEvent[];
  onEventClick: (ev: CalendarEvent) => void;
  onViewChange: (view: "month" | "week" | "day" | "agenda") => void;
  machinistMode?: boolean;
}

interface ActivityItem {
  id: string | number;
  userName: string;
  action: string;
  timeAgo: string;
  profileImage?: string;
  avatarUrl?: string | null;
  avatarPresetId?: string | null;
  rawNotif?: any;
  href?: string | null;
}

function normalizeEmployeeName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[.,;:!?'"]+$/g, "")
    .replace(/\s+/g, " ");
}

/** Prefer the person who took the action ("approved by X") over the subject of the sentence. */
function extractActorNameFromMessage(text: string): string | null {
  const byMatch = text.match(
    /\b(?:approved|rejected|declined|reviewed|completed|updated|created|assigned|cancelled|canceled)\s+by\s+([A-Z][a-zA-Z'-]+(?:\s+[A-Z][a-zA-Z'-]+){0,3})/
  );
  if (byMatch?.[1]) return byMatch[1].replace(/[.,;:!?'"]+$/g, "").trim();

  const plainBy = text.match(/\bby\s+([A-Z][a-zA-Z'-]+(?:\s+[A-Z][a-zA-Z'-]+){0,3})/);
  if (plainBy?.[1]) {
    const candidate = plainBy[1].replace(/[.,;:!?'"]+$/g, "").trim();
    if (!/^(director|admin|machinist|manager|user|staff|operator)$/i.test(candidate)) {
      return candidate;
    }
  }
  return null;
}

function resolveLiveEmployeeAvatar(
  empList: any[],
  opts: { userId?: number | null; userName?: string | null }
): { avatarUrl?: string; avatarPresetId: string | null; fullName?: string } {
  let found: any | undefined;

  const id = Number(opts.userId || 0);
  if (id > 0) {
    found = empList.find((e) => Number(e.id) === id);
  }

  if (!found && opts.userName) {
    const cleanSearch = normalizeEmployeeName(String(opts.userName));
    if (cleanSearch && cleanSearch !== "system") {
      found = empList.find((e) => normalizeEmployeeName(e.fullName || "") === cleanSearch);
      if (!found) {
        found = empList.find((e) => {
          const fn = normalizeEmployeeName(e.fullName || "");
          return fn.endsWith(` ${cleanSearch}`) || fn.startsWith(`${cleanSearch} `);
        });
      }
    }
  }

  if (!found) return { avatarPresetId: null };

  const avatarUrl =
    (typeof found.profileImage === "string" && found.profileImage.trim()) ||
    (typeof found.avatarUrl === "string" && found.avatarUrl.trim()) ||
    undefined;

  return {
    avatarUrl: avatarUrl || undefined,
    avatarPresetId: found.avatarPresetId != null ? String(found.avatarPresetId) : null,
    fullName: found.fullName ? String(found.fullName).trim() : undefined,
  };
}

export const CalendarRightPanel: React.FC<Props> = ({
  selectedDate,
  events,
  allEvents,
  onEventClick,
  onViewChange,
  machinistMode = false,
}: Props) => {
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [allActivities, setAllActivities] = useState<ActivityItem[]>([]);
  const [showAllActivitiesModal, setShowAllActivitiesModal] = useState(false);
  const [showAllTasksModal, setShowAllTasksModal] = useState(false);
  const [activitySearch, setActivitySearch] = useState("");
  const [taskSearch, setTaskSearch] = useState("");

  const handleActivityClick = (act: ActivityItem) => {
    const matchedEvent = allEvents.find((e) => String(e.id) === String(act.id));
    if (matchedEvent) {
      if (showAllActivitiesModal) setShowAllActivitiesModal(false);
      onEventClick(matchedEvent);
      return;
    }
    const href =
      act.href ||
      (act.rawNotif
        ? resolveNotificationHref(act.rawNotif, machinistMode ? "machinist" : "admin")
        : null);
    if (href) {
      if (showAllActivitiesModal) setShowAllActivitiesModal(false);
      window.location.href = href;
    }
  };

  // Fetch real activities from notifications (admin calendar only)
  useEffect(() => {
    if (machinistMode) return;
    const fetchActivities = async () => {
      try {
        const [notifRes, empRes] = await Promise.all([
          api.get("/api/notifications").catch(() => ({ data: {} })),
          api.get("/api/users/employees").catch(() => ({ data: [] })),
        ]);

        const list = notifRes.data?.notifications || [];
        const empList: any[] = Array.isArray(empRes.data)
          ? empRes.data
          : Array.isArray(empRes.data?.employees)
          ? empRes.data.employees
          : [];

        // Map notifications to activity log items
        const mapped: ActivityItem[] = list.map((n: any) => {
          let userName = "System";
          let rawAction = n.message || "";

          // Clean up HTML tags if any
          const cleanText = rawAction.replace(/<[^>]*>/g, "").trim();
          const textWithoutEmoji = cleanText.replace(/^[^\p{L}\p{N}\s]+/u, "").trim();

          // Check explicit meta user first
          const metaUser =
            n.meta?.actorName ||
            n.meta?.userName ||
            n.meta?.deletedBy ||
            n.meta?.createdByName ||
            n.meta?.updatedByName;

          if (metaUser && typeof metaUser === "string" && metaUser.trim()) {
            userName = metaUser.trim();
          }

          // Prefer the actor ("approved by X") over subject names in the message.
          const actorFromMessage = extractActorNameFromMessage(textWithoutEmoji);
          if (actorFromMessage) {
            userName = actorFromMessage;
          } else if (userName === "System") {
            if (
              textWithoutEmoji.startsWith("director ") ||
              textWithoutEmoji.startsWith("admin ") ||
              textWithoutEmoji.startsWith("machinist ")
            ) {
              const firstSpace = textWithoutEmoji.indexOf(" ");
              userName = textWithoutEmoji.slice(0, firstSpace);
            } else {
              const words = textWithoutEmoji.split(/\s+/);
              const SYSTEM_NOUNS = [
                "Quotation", "Sales", "Purchase", "System", "Inventory",
                "Customer", "Vendor", "Item", "Quality", "Job", "Contract",
                "New", "User", "Order", "Inspection", "Work", "Maintenance", "Absence"
              ];

              if (
                words.length > 1 &&
                /^[A-Z][a-z]+/.test(words[0]) &&
                /^[A-Z][a-z]+/.test(words[1]) &&
                !SYSTEM_NOUNS.includes(words[0])
              ) {
                userName = `${words[0]} ${words[1]}`;
              }
            }
          }

          // Prefer live employee profile (by user id, then exact name) over stale notification meta.
          const metaUserId =
            Number(
              n.meta?.employeeId ||
                n.meta?.userId ||
                n.meta?.actorId ||
                n.meta?.reviewedBy ||
                n.meta?.createdBy ||
                0
            ) || null;

          const live = resolveLiveEmployeeAvatar(empList, {
            userId: metaUserId,
            userName: userName !== "System" ? userName : null,
          });

          let avatarUrl = live.avatarUrl;
          let avatarPresetId = live.avatarPresetId;
          if (live.fullName) userName = live.fullName;

          // Only use meta avatars when we could not resolve a live employee.
          if (!avatarUrl && !avatarPresetId) {
            avatarUrl = n.meta?.profileImage || n.meta?.avatarUrl || undefined;
            avatarPresetId =
              n.meta?.avatarPresetId != null ? String(n.meta.avatarPresetId) : null;
          }

          // Format time ago
          const created = new Date(n.createdAt);
          const diffMs = new Date().getTime() - created.getTime();
          const diffMin = Math.max(1, Math.floor(diffMs / 60000));
          let timeAgo = `${diffMin} min ago`;
          if (diffMin >= 1440) {
            timeAgo = `${Math.floor(diffMin / 1440)}d ago`;
          } else if (diffMin >= 60) {
            timeAgo = `${Math.floor(diffMin / 60)}h ago`;
          }

          const href = resolveNotificationHref(n, machinistMode ? "machinist" : "admin");

          return {
            id: n.id,
            userName,
            action: cleanText,
            timeAgo,
            profileImage: avatarUrl,
            avatarPresetId,
            rawNotif: n,
            href,
          };
        });

        setAllActivities(mapped);
        setActivities(mapped.slice(0, 5));

        // Fallback to recent events if notifications are empty
        if (mapped.length === 0) {
          const sortedEvents = [...allEvents]
            .sort((a, b) => new Date(b.raw?.createdAt || 0).getTime() - new Date(a.raw?.createdAt || 0).getTime());

          const fallbackList: ActivityItem[] = sortedEvents.map((e) => ({
            id: e.id,
            userName: e.assignedUser?.fullName || "Staff",
            action: `scheduled "${e.title}"`,
            timeAgo: "Recently",
            profileImage: e.assignedUser?.profileImage || undefined,
            avatarPresetId:
              e.assignedUser?.avatarPresetId != null
                ? String(e.assignedUser.avatarPresetId)
                : null,
          }));
          setAllActivities(fallbackList);
          setActivities(fallbackList.slice(0, 5));
        }
      } catch (err) {
        console.error("Activity feed fetch error:", err);
      }
    };
    fetchActivities();
  }, [machinistMode, allEvents]);

  const isSelectedToday = isSameDay(selectedDate, new Date());
  const scheduleTitle = isSelectedToday
    ? "Today's Schedule"
    : selectedDate.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

  const daySchedule = events
    .filter((e) => eventOccursOnDay(e, selectedDate))
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  const upcomingDeadlines = allEvents
    .filter((e) => e.type === "task" && !e.isCompleted)
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())
    .slice(0, 4);

  const allTasksList = allEvents
    .filter((e) => e.type === "task")
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  const filteredActivities = allActivities.filter(a =>
    !activitySearch ||
    a.userName.toLowerCase().includes(activitySearch.toLowerCase()) ||
    a.action.toLowerCase().includes(activitySearch.toLowerCase())
  );

  const filteredTasksList = allTasksList.filter(t =>
    !taskSearch ||
    t.title.toLowerCase().includes(taskSearch.toLowerCase()) ||
    (t.assignedUser?.fullName || "").toLowerCase().includes(taskSearch.toLowerCase())
  );

  const getDurationString = (ev: CalendarEvent) => {
    if (ev.allDay) return "Full day";
    const start = new Date(ev.startAt);
    const end = new Date(ev.endAt);
    const diffMs = end.getTime() - start.getTime();
    const diffMins = Math.round(diffMs / 60000);
    if (diffMins >= 60) {
      const hrs = diffMins / 60;
      return hrs % 1 === 0 ? `${hrs}h` : `${hrs.toFixed(1)}h`;
    }
    return `${diffMins}m`;
  };

  const getEventTime = (ev: CalendarEvent) => {
    if (ev.allDay) return "09:00";
    const d = new Date(ev.startAt);
    return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
  };

  return (
    <div className="w-full lg:w-[320px] lg:max-w-[320px] shrink-0 space-y-6 lg:self-start">
      <div className="bg-white rounded-[24px] border border-[#EEEEEF] p-4 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-gray-900 text-sm">{scheduleTitle}</h3>
          <span className="bg-[#FCEAEA] text-[#A00000] text-xs font-bold px-2 py-0.5 rounded-full">
            {daySchedule.length}
          </span>
        </div>

        <div className="space-y-4 max-h-[300px] overflow-y-auto pr-1">
          {daySchedule.length === 0 ? (
            <p className="text-xs text-gray-400 py-4 text-center">
              {isSelectedToday ? "No schedules for today" : "No schedules for this day"}
            </p>
          ) : (
            daySchedule.map((ev) => {
              const colors = layerColor(ev.type, Boolean(ev.linkedPO));
              return (
                <div key={ev.id} className="flex gap-3 group items-start">
                  <span className="text-[11px] font-semibold text-gray-400 mt-1.5 w-8 text-right shrink-0">
                    {getEventTime(ev)}
                  </span>
                  <button
                    onClick={() => onEventClick(ev)}
                    className="flex-1 flex items-center justify-between text-left p-2.5 rounded-xl border border-[#EEEEEF] hover:shadow-sm transition-all"
                    style={{ borderLeftWidth: "4px", borderLeftColor: colors.main }}
                  >
                    <div className="min-w-0 pr-2">
                      <p className="text-[12px] font-bold text-gray-900 truncate">{ev.title}</p>
                      <span className="text-[10px] text-gray-400 font-medium flex items-center gap-1 mt-0.5">
                        <span className="w-1.5 h-1.5 rounded-full" style={{ background: colors.main }} />
                        {ev.type.charAt(0).toUpperCase() + ev.type.slice(1)}
                      </span>
                    </div>
                    <span className="shrink-0 bg-gray-50 border border-gray-100 text-gray-500 text-[10px] font-bold px-1.5 py-0.5 rounded-md">
                      {getDurationString(ev)}
                    </span>
                  </button>
                </div>
              );
            })
          )}
        </div>

        <button
          onClick={() => onViewChange("day")}
          className="w-full text-center text-xs font-semibold text-[#A00000] hover:text-[#8A0000] mt-3 pt-3 border-t border-gray-50 block transition-colors"
        >
          View full schedule →
        </button>
      </div>

      {!machinistMode && (
        <>
          <div className="bg-white rounded-[24px] border border-[#EEEEEF] p-4 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-gray-900 text-sm">Team Activity</h3>
              <button
                type="button"
                onClick={() => setShowAllActivitiesModal(true)}
                className="text-xs text-[#A00000] font-semibold hover:underline cursor-pointer transition-colors"
              >
                View All
              </button>
            </div>

            <div className="space-y-3.5 overflow-x-hidden">
              {activities.length === 0 ? (
                <p className="text-xs text-gray-400 py-4 text-center">No recent activities</p>
              ) : (
                activities.map((act) => (
                  <div
                    key={act.id}
                    onClick={() => handleActivityClick(act)}
                    className="flex gap-2.5 items-start p-1.5 -mx-1.5 rounded-lg transition-colors cursor-pointer hover:bg-gray-50"
                  >
                    <EmployeeAvatar
                      name={act.userName || "User"}
                      avatarUrl={act.profileImage || act.avatarUrl || undefined}
                      avatarPresetId={act.avatarPresetId != null ? String(act.avatarPresetId) : null}
                      size="sm"
                      className="!w-9 !h-9 rounded-full shrink-0 border border-gray-200 overflow-hidden shadow-sm"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-[11px] leading-relaxed text-gray-800">
                        <span className="font-bold text-gray-900">{act.userName} </span>
                        {act.action}
                      </p>
                      <span className="text-[9px] text-gray-400 block mt-0.5">{act.timeAgo}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white rounded-[24px] border border-[#EEEEEF] p-4 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-gray-900 text-sm">Upcoming Deadlines</h3>
              <button
                type="button"
                onClick={() => setShowAllTasksModal(true)}
                className="text-xs text-[#A00000] font-semibold hover:underline cursor-pointer transition-colors"
              >
                All Tasks
              </button>
            </div>

            <div className="space-y-3">
              {upcomingDeadlines.length === 0 ? (
                <p className="text-xs text-gray-400 py-3 text-center">No upcoming deadlines</p>
              ) : (
                upcomingDeadlines.map((dl) => {
                  const isTodayDeadline = isSameDay(new Date(dl.startAt), new Date());
                  return (
                    <div
                      key={dl.id}
                      onClick={() => onEventClick(dl)}
                      className="flex items-center justify-between py-1 px-2 -mx-2 rounded-lg hover:bg-gray-50 cursor-pointer transition-colors border-b border-gray-50 last:border-0"
                    >
                      <div className="flex items-center gap-2 min-w-0 pr-2">
                        <span className="w-2 h-2 rounded-full shrink-0 bg-yellow-500" style={{ background: isTodayDeadline ? "#EF4444" : "#F59E0B" }} />
                        <span className="text-xs font-medium text-gray-700 truncate">{dl.title}</span>
                      </div>
                      <span className={`text-[10px] font-bold shrink-0 ${isTodayDeadline ? "text-red-500" : "text-gray-400"}`}>
                        {isTodayDeadline ? "Due Today" : new Date(dl.startAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}

      {showAllActivitiesModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-[fadeIn_150ms_ease]">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-xl max-h-[85vh] flex flex-col overflow-hidden border border-gray-100">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-red-50 text-[#A00000] flex items-center justify-center">
                  <Activity className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-base">Team Activity Feed</h3>
                  <p className="text-xs text-gray-500">{allActivities.length} total activities</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAllActivitiesModal(false)}
                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-gray-100">
              <div className="relative">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search team activities..."
                  value={activitySearch}
                  onChange={(e) => setActivitySearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-gray-200 outline-none focus:border-[#A00000]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {filteredActivities.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-8">No activities found</p>
              ) : (
                filteredActivities.map((act) => (
                  <div
                    key={act.id}
                    onClick={() => handleActivityClick(act)}
                    className="flex gap-3 items-start p-3 rounded-2xl border border-gray-100 hover:border-gray-200 transition-all cursor-pointer hover:bg-red-50/20"
                  >
                    <EmployeeAvatar
                      name={act.userName || "User"}
                      avatarUrl={act.profileImage || act.avatarUrl || undefined}
                      avatarPresetId={act.avatarPresetId != null ? String(act.avatarPresetId) : null}
                      size="sm"
                      className="!w-9 !h-9 rounded-full shrink-0 border border-gray-200 overflow-hidden"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-gray-800 leading-relaxed">
                        <span className="font-bold text-gray-900">{act.userName} </span>
                        {act.action}
                      </p>
                      <span className="text-[10px] text-gray-400 mt-1 block">{act.timeAgo}</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="px-6 py-3 border-t border-gray-100 bg-gray-50/50 flex justify-end">
              <button
                type="button"
                onClick={() => setShowAllActivitiesModal(false)}
                className="px-4 py-2 bg-gray-900 hover:bg-gray-800 text-white rounded-xl text-xs font-semibold transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {showAllTasksModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-[fadeIn_150ms_ease]">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden border border-gray-100">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                  <CheckSquare className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-base">All Tasks & Deadlines</h3>
                  <p className="text-xs text-gray-500">{allTasksList.length} total tasks scheduled</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAllTasksModal(false);
                    onViewChange("agenda");
                  }}
                  className="px-3 py-1.5 bg-[#FCEAEA] text-[#A00000] hover:bg-red-100 text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  Agenda View
                </button>
                <button
                  type="button"
                  onClick={() => setShowAllTasksModal(false)}
                  className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 border-b border-gray-100">
              <div className="relative">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search tasks by title or assignee..."
                  value={taskSearch}
                  onChange={(e) => setTaskSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-gray-200 outline-none focus:border-[#A00000]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-3">
              {filteredTasksList.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-8">No tasks found</p>
              ) : (
                filteredTasksList.map((t) => {
                  const isTodayDeadline = isSameDay(new Date(t.startAt), new Date());
                  const isPast = new Date(t.startAt) < new Date() && !isTodayDeadline;
                  return (
                    <div
                      key={t.id}
                      onClick={() => {
                        setShowAllTasksModal(false);
                        onEventClick(t);
                      }}
                      className="flex items-center justify-between p-3.5 rounded-2xl border border-gray-100 hover:border-gray-200 hover:bg-gray-50/60 cursor-pointer transition-all"
                    >
                      <div className="flex items-center gap-3 min-w-0 pr-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{
                            background: t.isCompleted
                              ? "#10B981"
                              : isTodayDeadline
                              ? "#EF4444"
                              : isPast
                              ? "#F59E0B"
                              : "#3B82F6",
                          }}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-gray-900 truncate">{t.title}</p>
                          <p className="text-[11px] text-gray-400 truncate mt-0.5">
                            {t.assignedUser?.fullName || "Unassigned"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            t.isCompleted
                              ? "bg-emerald-50 text-emerald-700"
                              : isTodayDeadline
                              ? "bg-red-50 text-red-600"
                              : isPast
                              ? "bg-amber-50 text-amber-700"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {t.isCompleted
                            ? "Completed"
                            : isTodayDeadline
                            ? "Due Today"
                            : new Date(t.startAt).toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                              })}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-6 py-3 border-t border-gray-100 bg-gray-50/50 flex justify-end">
              <button
                type="button"
                onClick={() => setShowAllTasksModal(false)}
                className="px-4 py-2 bg-gray-900 hover:bg-gray-800 text-white rounded-xl text-xs font-semibold transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
