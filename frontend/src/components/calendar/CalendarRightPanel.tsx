import React, { useEffect, useState } from "react";
import { MotionConfig, motion } from "motion/react";
import { Badge } from "../ui/Badge";
import { X, Search, Calendar, CheckSquare } from "lucide-react";
import { ActivityModal, ActivitySkeleton, ActivityTimeline, toRows, type ActivityItem } from "./ActivityTimeline";
import { api } from "../../lib/api";
import type { CalendarEvent } from "../../types/calendar.types";
import { isSameDay } from "../../lib/calendarUtils";
import { resolveNotificationHref } from "../../lib/notificationHref";
import { ScheduleTimeline } from "./ScheduleTimeline";
import { SectionSkeleton } from "./InsightsSkeletons";

interface Props {
  selectedDate: Date;
  events: CalendarEvent[];
  allEvents: CalendarEvent[];
  onEventClick: (ev: CalendarEvent) => void;
  onViewChange: (view: "month" | "week" | "day" | "agenda") => void;
  onSelectDay: (d: Date) => void;
  machinistMode?: boolean;
  section: "timeline" | "activity" | "deadlines";
  loading?: boolean;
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
  onSelectDay,
  machinistMode = false,
  section,
  loading = false,
}: Props) => {
  const [allActivities, setAllActivities] = useState<ActivityItem[]>([]);
  const [showAllActivitiesModal, setShowAllActivitiesModal] = useState(false);
  const [showAllTasksModal, setShowAllTasksModal] = useState(false);
  const [taskSearch, setTaskSearch] = useState("");
  const [feedLoading, setFeedLoading] = useState(true);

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
    if (machinistMode || section !== "activity") return;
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
        }
      } catch (err) {
        console.error("Activity feed fetch error:", err);
      } finally {
        setFeedLoading(false);
      }
    };
    fetchActivities();
  }, [machinistMode, section, allEvents]);

  const upcomingDeadlines = allEvents
    .filter((e) => e.type === "task" && !e.isCompleted)
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())
    .slice(0, 4);

  const allTasksList = allEvents
    .filter((e) => e.type === "task")
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  const recentRows = toRows(allActivities).slice(0, 6);

  const filteredTasksList = allTasksList.filter(t =>
    !taskSearch ||
    t.title.toLowerCase().includes(taskSearch.toLowerCase()) ||
    (t.assignedUser?.fullName || "").toLowerCase().includes(taskSearch.toLowerCase())
  );

  return (
    <div className="w-full min-w-0 space-y-4">
      {section === "timeline" && (
        <ScheduleTimeline
          selectedDate={selectedDate}
          events={events}
          onSelectDay={onSelectDay}
          onEventClick={onEventClick}
          onViewAll={() => onViewChange("day")}
        />
      )}

      {section === "activity" && !machinistMode && (
        <MotionConfig reducedMotion="user" transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}>
          <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} aria-label="Team Activity">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-base font-semibold text-gray-900">
                  Team Activity
                  {!feedLoading && <Badge>{allActivities.length} updates</Badge>}
                </h3>
                <p className="mt-0.5 text-sm text-gray-500">What your team has been working on lately.</p>
              </div>
              <button type="button" onClick={() => setShowAllActivitiesModal(true)} className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-semibold text-primary transition-colors hover:bg-gray-50">View All</button>
            </div>
            {feedLoading ? (
              <ActivitySkeleton />
            ) : recentRows.length === 0 ? (
              <p className="py-8 text-center text-sm text-gray-500">No recent activities</p>
            ) : (
              <ActivityTimeline rows={recentRows} onSelect={handleActivityClick} />
            )}
          </motion.section>
        </MotionConfig>
      )}

      {section === "deadlines" && !machinistMode && (
        <section aria-label="Upcoming Deadlines">
          {loading ? (
            <SectionSkeleton label="upcoming deadlines" rows={4} />
          ) : (
            <>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-semibold text-gray-900">
                  Upcoming Deadlines
                  <Badge>{upcomingDeadlines.length}</Badge>
                </h3>
                <button type="button" onClick={() => setShowAllTasksModal(true)} className="text-sm font-medium text-primary hover:underline">All Tasks</button>
              </div>
              {upcomingDeadlines.length === 0 ? (
                <p className="py-3 text-sm text-gray-600">No upcoming deadlines</p>
              ) : (
                    <ul className="divide-y divide-gray-100">
                      {upcomingDeadlines.map((dl) => {
                        const due = new Date(dl.startAt);
                        const today = isSameDay(due, new Date());
                        const late = !today && due < new Date();
                        return (
                          <li key={dl.id}>
                            <button type="button" onClick={() => onEventClick(dl)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-gray-100">
                              <span className="w-24 shrink-0 text-gray-600">{due.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
                              <span className="min-w-0 flex-1 truncate font-medium text-gray-900">{dl.title}</span>
                              <Badge variant={late ? "error" : today ? "warning" : "info"}>{late ? "Overdue" : today ? "Due today" : "Upcoming"}</Badge>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
              )}
            </>
          )}
        </section>
      )}

      {showAllActivitiesModal && (
        <ActivityModal items={allActivities} onClose={() => setShowAllActivitiesModal(false)} onSelect={handleActivityClick} />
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
