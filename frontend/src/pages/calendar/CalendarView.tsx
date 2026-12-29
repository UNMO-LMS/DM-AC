import { Segmented } from "antd";
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
import { MachinistLayout } from "../../components/machinist/MachinistLayout";
import { NotificationBellButton } from "../../components/notifications/NotificationBellButton";
import { calendarService } from "../../api/calendarService";
import { useCalendar } from "../../hooks/useCalendar";
import { CalendarSidebar } from "../../components/calendar/CalendarSidebar";
import { CalendarToolbar } from "../../components/calendar/CalendarToolbar";
import { MyCalendars } from "../../components/calendar/MyCalendars";
import { PillSearch } from "../../components/ui/pill-search";
import { MonthGrid, DayMorePopover } from "../../components/calendar/MonthView";
import { WeekDayGrid } from "../../components/calendar/WeekDayGrid";
import { AgendaView } from "../../components/calendar/AgendaView";
import { EventCreateModal } from "../../components/calendar/EventCreateModal";
import { EventSidebar } from "../../components/calendar/EventSidebar";
import { QuickCreatePopover } from "../../components/calendar/QuickCreatePopover";
import { CalendarRightPanel } from "../../components/calendar/CalendarRightPanel";
import { InsightsTabs } from "../../components/calendar/InsightsTabs";
import "./calendarPage.css";
import "./calendarSimple.css";
import { DateJumper } from "../../components/calendar/DateJumper";
import { CalendarHeatmapCard } from "../../components/calendar/CalendarHeatmapCard";
import { YearView } from "../../components/calendar/YearView";
import "./calendarCash.css";
import "./calendarEvent.css";
import "./calendarGoogle.css";
import "./calendarOutlook.css";
import { CalendarDays, ChevronRight, Menu, Plus, Search } from "lucide-react";
import type { CalendarEvent, CalendarEventType } from "../../types/calendar.types";
import { addDays, clampCalendarAnchor, formatDateKey } from "../../lib/calendarUtils";
import { showSuccessToast } from "../../components/ui/CustomToast";
import { employeeService } from "../../api/employeeService";
import { Clock, FileText, Users } from "lucide-react";

interface CalendarViewProps {
  overrideAssignedUserId?: string;
  isMachinistPortalView?: boolean;
}

export const CalendarView: React.FC<CalendarViewProps> = ({ overrideAssignedUserId, isMachinistPortalView }) => {
  const navigate = useNavigate();
  const {
    loading,
    events,
    allEvents,
    view,
    setView,
    anchorDate,
    setAnchorDate,
    selectedDate,
    setSelectedDate,
    layers,
    setLayers,
    filters,
    setFilters,
    refetch,
    goToday,
    goPrev,
    goNext,
    canGoPrev,
    canGoNext,
    weekDays,
    myTasks,
    dayCount,
    setDayCount,
  } = useCalendar();

  // Scope to machinist if specified
  useEffect(() => {
    if (overrideAssignedUserId) {
      setFilters(prev => ({
        ...prev,
        assignedUserId: overrideAssignedUserId
      }));
    }
  }, [overrideAssignedUserId, setFilters]);

  // Listen for "Create Event" header button action or ?create=true URL query
  useEffect(() => {
    const handleOpenCreate = () => {
      setEditEvent(null);
      setModalType("event");
      setModalOpen(true);
    };
    window.addEventListener("mrp:open-create-event", handleOpenCreate);

    const params = new URLSearchParams(window.location.search);
    if (params.get("create") === "true") {
      handleOpenCreate();
      window.history.replaceState({}, "", window.location.pathname);
    }

    return () => window.removeEventListener("mrp:open-create-event", handleOpenCreate);
  }, []);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalType, setModalType] = useState<CalendarEventType>("event");
  const [editEvent, setEditEvent] = useState<CalendarEvent | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftStart, setDraftStart] = useState<Date | undefined>();
  const [draftEnd, setDraftEnd] = useState<Date | undefined>();
  const [peopleSearch, setPeopleSearch] = useState("");
  const [workWeek, setWorkWeek] = useState(false);
  const [showInsights, setShowInsights] = useState(false);
  const [sideOpen, setSideOpen] = useState(() => window.innerWidth >= 1200);
  // Sidebar toggle: layout ek dafa badalta hai, phir board sirf transform se slide hota hai
  const mainRef = useRef<HTMLDivElement>(null);
  const mainFrom = useRef<number | null>(null);
  const toggleSide = () => {
    mainFrom.current = mainRef.current?.getBoundingClientRect().left ?? null;
    setSideOpen((o) => !o);
  };
  useLayoutEffect(() => {
    const el = mainRef.current;
    const from = mainFrom.current;
    mainFrom.current = null;
    if (!el || from === null || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const dx = from - el.getBoundingClientRect().left;
    if (!dx) return;
    const slide = el.animate([{ transform: `translateX(${dx}px)` }, { transform: "none" }], { duration: 280, easing: "cubic-bezier(.2, 0, 0, 1)" });
    return () => slide.cancel();
  }, [sideOpen]);
  const [totalEmployeesCount, setTotalEmployeesCount] = useState(0);
  const [availableEmployeesCount, setAvailableEmployeesCount] = useState(0);

  const [hoverEvent, setHoverEvent] = useState<CalendarEvent | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const [moreDay, setMoreDay] = useState<{ day: Date; events: CalendarEvent[]; rect: DOMRect } | null>(null);
  const [quickCreate, setQuickCreate] = useState<{ start: Date; end: Date; rect: DOMRect } | null>(null);

  // Fetch employees count and available count (admin calendar only)
  useEffect(() => {
    if (isMachinistPortalView) return;
    const fetchEmployeesCount = async () => {
      try {
        const emps = await employeeService.getAll();
        setTotalEmployeesCount(emps.length);

        // Compute available ones
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const todayEnd = todayStart + 24 * 60 * 60 * 1000;
        const busyUserIds = new Set<number>();

        allEvents.forEach(ev => {
          if (ev.isCompleted) return;
          const start = new Date(ev.startAt).getTime();
          const end = new Date(ev.endAt).getTime();
          if (start < todayEnd && end >= todayStart) {
            ev.assignedTo.forEach(userIdStr => {
              const uId = Number(userIdStr);
              if (uId && (ev.type === "absence" || ev.type === "appointment" || ev.type === "event")) {
                busyUserIds.add(uId);
              }
            });
          }
        });

        const available = emps.filter(e => !busyUserIds.has(e.id)).length;
        setAvailableEmployeesCount(available);
      } catch (err) {
        console.error("Failed to load employees for stats:", err);
      }
    };
    fetchEmployeesCount();
  }, [allEvents, isMachinistPortalView]);

  const handleEventHover = useCallback((ev: CalendarEvent | null) => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    if (!ev || pinned.current) return;
    hoverTimer.current = setTimeout(() => setHoverEvent(ev), 150);
  }, []);

  const [panelOpen, setPanelOpen] = useState(false);
  const [openSignal, setOpenSignal] = useState(0);
  const pinned = useRef(false);
  const lastPicked = useRef<CalendarEvent | null>(null);
  const lastSlot = useRef<{ start: Date; end: Date; at: number } | null>(null);
  const panelTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const slotTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const selectEvent = useCallback((ev: CalendarEvent | null) => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    pinned.current = Boolean(ev);
    setHoverEvent(ev);
    if (ev) setOpenSignal((n) => n + 1);
    // Panel thori der baad, taake double-click beech mein na ruke
    if (ev) lastPicked.current = ev;
    clearTimeout(panelTimer.current);
    panelTimer.current = setTimeout(() => setPanelOpen(Boolean(ev)), 220);
  }, []);

  // Panel ke bahar click = panel band. Events, mini calendar, popups aur modal ko chhor kar.
  const closedOutside = useRef(false);
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      closedOutside.current = false;
      const target = e.target;
      if (!panelOpen || e.button !== 0 || !(target instanceof Element) || target === document.documentElement) return;
      if (target.closest('.gc-drawer, .cal-chip, .cal-block, [data-event-block], .cal-agenda__item, .cal-more, .cal-pop, .mcal, [role="dialog"], [role="alertdialog"], .evm-backdrop, .ant-modal-root, .ant-tooltip, .ant-popover')) return;
      closedOutside.current = true;
      clearTimeout(panelTimer.current);
      setPanelOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [panelOpen]);

  useEffect(() => {
    pinned.current = false;
    setHoverEvent(null);
  }, [selectedDate]);

  const openCreate = (type: CalendarEventType) => {
    if (isMachinistPortalView && type !== "absence") return;
    setEditEvent(null);
    setDraftStart(undefined);
    setDraftEnd(undefined);
    setModalType(isMachinistPortalView ? "absence" : type);
    setDraftTitle("");
    setModalOpen(true);
  };

  const openEdit = useCallback((ev: CalendarEvent) => {
    if (ev.isCompleted && !isMachinistPortalView) {
      toast.error("Completed events cannot be edited");
      return;
    }
    if (ev.linkedEntityType && ev.linkedEntityId) {
      if (ev.linkedEntityType === "purchase_order") {
        navigate(`/purchase-orders/edit/${ev.linkedEntityId}`);
        return;
      }
      if (ev.linkedEntityType === "sales_order") {
        navigate(`/sales-orders/edit/${ev.linkedEntityId}`);
        return;
      }
      if (ev.linkedEntityType === "quotation") {
        navigate(`/quotations/edit/${ev.linkedEntityId}`);
        return;
      }
      if (ev.linkedEntityType === "job") {
        navigate(`/jobs/edit/${ev.linkedEntityId}`);
        return;
      }
    }
    setEditEvent(ev);
    setModalOpen(true);
  }, [isMachinistPortalView, navigate]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const eventIdParam = params.get("event") || params.get("eventId");
    const absenceIdParam = params.get("absenceId");
    if ((eventIdParam || absenceIdParam) && allEvents.length > 0) {
      let found: CalendarEvent | undefined = undefined;
      if (absenceIdParam) {
        found = allEvents.find(
          (e) =>
            String((e as any).machinistAbsenceId) === String(absenceIdParam) ||
            String(e.id) === String(-(4_000_000 + Number(absenceIdParam)))
        );
      }
      if (!found && eventIdParam) {
        found = allEvents.find(
          (e) =>
            String(e.id) === String(eventIdParam) ||
            String((e as any).machinistAbsenceId) === String(eventIdParam)
        );
      }
      if (found) {
        const evDate = new Date(found.startAt || (found as any).startDate);
        if (!isNaN(evDate.getTime())) {
          setAnchorDate(evDate);
          setSelectedDate(evDate);
        }
        openEdit(found);
        window.history.replaceState({}, "", window.location.pathname);
      }
    }
  }, [allEvents, openEdit, setAnchorDate, setSelectedDate]);

  const handleSave = async (payload: Record<string, unknown>, id?: string) => {
    try {
      if (id) {
        const res = await calendarService.update(id, payload);
        if (payload.type === "absence" || String(id).startsWith("-")) {
          showSuccessToast(
            res?.message || "Leave updated successfully"
          );
        } else {
          showSuccessToast("Event updated");
        }
      } else {
        const res = await calendarService.create(payload);
        if (payload.type === "absence") {
          if (res?.pending) {
            showSuccessToast(
              res.message || "Leave request sent to your line manager"
            );
          } else {
            showSuccessToast(res?.message || "Leave approved and added to the calendar");
          }
        } else {
          showSuccessToast("Event created");
        }
      }
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save event");
      throw err;
    }
  };

  const handleDelete = async (id: string | number) => {
    try {
      const res = await calendarService.delete(id);
      showSuccessToast(res?.message || "Leave request cancelled successfully");
      setHoverEvent(null);
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to cancel leave");
    }
  };

  const handleComplete = async (ev: CalendarEvent) => {
    try {
      if (!ev.isCompleted && (ev.type === "event" || ev.type === "appointment")) {
        const start = new Date(ev.startAt);
        if (start > new Date()) {
          toast.error("Cannot mark this event complete before it starts");
          return;
        }
      }
      await calendarService.markComplete(ev.id, !ev.isCompleted);
      showSuccessToast(ev.isCompleted ? "Marked incomplete" : "Marked complete");
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update");
    }
  };

  const handleSlotClick = (day: Date, startMin: number, endMin: number, rect: DOMRect) => {
    if (isMachinistPortalView) return;
    const start = new Date(day);
    start.setHours(Math.floor(startMin / 60), startMin % 60, 0, 0);
    const end = new Date(day);
    end.setHours(Math.floor(endMin / 60), endMin % 60, 0, 0);
    lastSlot.current = { start, end, at: Date.now() };
    clearTimeout(slotTimer.current);
    slotTimer.current = setTimeout(() => setQuickCreate({ start, end, rect }), 250);
  };

  const createOn = (day: Date, start?: Date, end?: Date) => {
    setSelectedDate(day);
    setAnchorDate(day);
    setEditEvent(null);
    setDraftTitle("");
    setDraftStart(start);
    setDraftEnd(end);
    setModalType(isMachinistPortalView ? "absence" : "event");
    setModalOpen(true);
  };

  // Double-click: event par edit, khali jagah par naya event
  const handleBoardDoubleClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    clearTimeout(panelTimer.current);
    clearTimeout(slotTimer.current);
    setQuickCreate(null);
    if (target.closest(".cal-chip, [data-event-block]")) {
      const picked = lastPicked.current;
      if (picked) {
        setPanelOpen(false);
        openEdit(picked);
      }
      return;
    }
    if (target.closest(".cal-more")) return;
    const label = target.closest(".cal-day")?.querySelector(".cal-day__num:not(:disabled)")?.getAttribute("aria-label");
    if (label) {
      createOn(new Date(label.split(",")[0]));
      return;
    }
    const slot = lastSlot.current;
    if (slot && Date.now() - slot.at < 800) createOn(slot.start, slot.start, slot.end);
  };

  const saveQuickEvent = async (title: string) => {
    if (!quickCreate) return;
    const date = formatDateKey(quickCreate.start);
    const pad = (n: number) => String(n).padStart(2, "0");
    await handleSave({
      type: "event",
      title,
      date,
      startTime: `${pad(quickCreate.start.getHours())}:${pad(quickCreate.start.getMinutes())}`,
      endTime: `${pad(quickCreate.end.getHours())}:${pad(quickCreate.end.getMinutes())}`,
    });
    setQuickCreate(null);
  };

  const filteredByPeople = peopleSearch.trim()
    ? events.filter((e) => e.assignedUser?.fullName?.toLowerCase().includes(peopleSearch.toLowerCase()))
    : events;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLSelectElement) return;
      if (e.key === "t" || e.key === "T") goToday();
      if ((e.key === "n" || e.key === "N") && !modalOpen) {
        e.preventDefault();
        openCreate("event");
      }
      const shortcut = ({ d: "day", w: "week", m: "month", y: "year", a: "agenda" } as const)[e.key.toLowerCase() as "d" | "w" | "m" | "y" | "a"];
      if (shortcut) setView(shortcut);
      if (e.key === "ArrowLeft" && canGoPrev) goPrev();
      if (e.key === "ArrowRight" && canGoNext) goNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goToday, goPrev, goNext, canGoPrev, canGoNext, setView, modalOpen]);

  const displayDays =
    view === "day" ? Array.from({ length: dayCount }, (_, i) => addDays(anchorDate, i)) : workWeek ? weekDays.filter((d) => d.getDay() !== 0 && d.getDay() !== 6) : weekDays;

  // Stats calculation
  const now = new Date();
  const upcomingEventsCount = allEvents.filter(e => new Date(e.startAt) > now).length;
  const pendingTasksCount = allEvents.filter(e => e.type === "task" && !e.isCompleted).length;

  // Schedule Hours Calculation (sum of event durations this week)
  const totalScheduleHours = React.useMemo(() => {
    const ws = weekDays[0]?.getTime() || 0;
    const we = (weekDays[6]?.getTime() || 0) + 24 * 60 * 60 * 1000;
    let mins = 0;
    allEvents.forEach(e => {
      const start = new Date(e.startAt).getTime();
      if (start >= ws && start <= we && !e.allDay) {
        mins += (new Date(e.endAt).getTime() - start) / 60000;
      }
    });
    return Math.round(mins / 60);
  }, [allEvents, weekDays]);

  // Overdue tasks count
  const overdueTasksCount = React.useMemo(() => {
    return allEvents.filter(e => e.type === "task" && !e.isCompleted && e.status === "overdue").length;
  }, [allEvents]);

  // Events happening this week
  const thisWeekEventsCount = React.useMemo(() => {
    const ws = weekDays[0]?.getTime() || 0;
    const we = (weekDays[weekDays.length - 1]?.getTime() || 0) + 24 * 60 * 60 * 1000;
    return allEvents.filter(e => {
      const start = new Date(e.startAt).getTime();
      return start >= ws && start <= we && !e.isCompleted;
    }).length;
  }, [allEvents, weekDays]);

  const LayoutComponent = isMachinistPortalView ? MachinistLayout : DashboardLayout;

  const searchEl = (
    <PillSearch
      label="Search events"
      placeholder="Search events..."
      value={filters.search ?? ""}
      onChange={(s) => setFilters((f) => ({ ...f, search: s }))}
      className="w-[clamp(150px,24vw,320px)]"
    />
  );

  const toolbarEl = (
    <CalendarToolbar
                  view={view}
                  anchor={anchorDate}
                  onToday={goToday}
                  onPrev={goPrev}
                  onNext={goNext}
                  canGoPrev={canGoPrev}
                  canGoNext={canGoNext}
                  onViewChange={(v) => { setWorkWeek(false); setView(v); }}
                  workWeek={workWeek}
                  onNew={isMachinistPortalView ? undefined : openCreate}
                  onWorkWeek={() => { setWorkWeek(true); setView("week"); }}
                  dayCount={dayCount}
                  onDayCount={(n) => { setDayCount(n); setView("day"); }}
                  layers={layers}
                  onLayers={setLayers}
                  hidden={filters.hidden ?? []}
                  onHidden={(hidden) => setFilters((f) => ({ ...f, hidden }))}
                  renderTitle={(title) => (
                    <DateJumper
                      title={title}
                      selected={selectedDate}
                      events={filteredByPeople}
                      onOpenDay={(d) => {
                        setSelectedDate(d);
                        setAnchorDate(d);
                        setView("day");
                      }}
                      onEventClick={selectEvent}
                    />
                  )}
                />
  );

  return (
    <LayoutComponent {...(isMachinistPortalView ? { title: "Calendar", subtitle: "Your schedule and leave requests" } : { hideHeader: true })}>
      <TagGatedSection entityType="calendar" sectionKey="calendar_events">
      <div className={`calx calx-simple calx-gc calx-ev calx-outlook p-4 sm:p-6 flex flex-col max-w-[1800px] mx-auto w-full min-w-0 gap-4 ${!isMachinistPortalView && showInsights ? "is-insights" : ""}`}>
        {!isMachinistPortalView && (
          <div className="calx-head sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 -mx-4 -mt-4 px-4 py-3 sm:-mx-6 sm:-mt-6 sm:px-6 bg-white border-b border-gray-200">
            <div className="gc-brand">
              <button type="button" className="gc-icon" aria-label="Toggle sidebar" aria-expanded={sideOpen} onClick={toggleSide}>
                <Menu />
              </button>
              <span className="gc-logo"><CalendarDays /></span>
              <h1>Calendar</h1>
            </div>
            <div className="gc-toolbar">{toolbarEl}</div>
            <div className="flex flex-wrap items-center justify-end gap-2.5">
              {searchEl}
              <Segmented
                className="gc-tabs"
                options={["Calendar", "Insights"]}
                value={showInsights ? "Insights" : "Calendar"}
                onChange={(v) => setShowInsights(v === "Insights")}
              />
              <NotificationBellButton />

            </div>
          </div>
        )}
        <div className="gc-body flex flex-col lg:flex-row gap-6 flex-1 min-w-0">

          {/* Calendar Sidebar */}
          <div className={`calx-side gc-side w-full lg:w-[320px] shrink-0 ${!isMachinistPortalView && !sideOpen ? "is-closed" : ""}`}>
            <button type="button" className="gc-create" onClick={() => openCreate(isMachinistPortalView ? "absence" : "event")}>
              <Plus /> Create
            </button>
            <CalendarSidebar section="picker"
              anchor={anchorDate}
              selected={selectedDate}
              events={filteredByPeople}
              allEvents={allEvents}
              layers={layers}
              onLayersChange={setLayers}
              onSelectDay={(d) => {
                setSelectedDate(d);
                setPanelOpen(true);
                setAnchorDate(d);
              }}
              onMonthChange={(d) => setAnchorDate(clampCalendarAnchor(d))}
              onCreate={openCreate}
              peopleSearch={peopleSearch}
              onPeopleSearch={setPeopleSearch}
              machinistMode={isMachinistPortalView}
            />
            <label className="gc-people">
              <Search />
              <input type="text" aria-label="Search for people" placeholder="Search for people" value={peopleSearch} onChange={(e) => setPeopleSearch(e.target.value)} />
            </label>
            <MyCalendars layers={layers} onLayers={setLayers} />
                      </div>

          {/* Center Main Calendar Container */}
          <div ref={mainRef} className="flex-1 flex flex-col min-w-0 min-h-0">

            {/* Top Summary Cards */}
            {!isMachinistPortalView && showInsights && (
              <div className="calx-stats grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4 shrink-0">
                {/* Card 1: Upcoming Events */}
                <div className="bg-white rounded-2xl border border-[#EEEEEF] p-4 shadow-sm flex flex-col justify-between h-[110px]">
                  <div className="flex items-center justify-between w-full">
                    <div className="w-8 h-8 rounded-lg bg-[#FCEAEA] flex items-center justify-center text-[#A00000] shrink-0">
                      <FileText className="w-4.5 h-4.5" />
                    </div>
                    <span className="text-[10px] font-bold text-green-600 bg-green-50 px-1.5 py-0.5 rounded-md">
                      +{thisWeekEventsCount} this wk
                    </span>
                  </div>
                  <div className="mt-2">
                    <span className="text-2xl font-extrabold text-gray-900 leading-none">{upcomingEventsCount}</span>
                    <span className="text-[10px] font-bold text-gray-400 block mt-1">Upcoming Events</span>
                  </div>
                </div>

                {/* Card 2: Pending Tasks */}
                <div className="bg-white rounded-2xl border border-[#EEEEEF] p-4 shadow-sm flex flex-col justify-between h-[110px]">
                  <div className="flex items-center justify-between w-full">
                    <div className="w-8 h-8 rounded-lg bg-[#FFF3E0] flex items-center justify-center text-orange-500 shrink-0">
                      <Clock className="w-4.5 h-4.5" />
                    </div>
                    {overdueTasksCount > 0 ? (
                      <span className="text-[10px] font-bold text-red-600 bg-red-50 px-1.5 py-0.5 rounded-md">
                        {overdueTasksCount} overdue
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-green-600 bg-green-50 px-1.5 py-0.5 rounded-md">
                        on track
                      </span>
                    )}
                  </div>
                  <div className="mt-2">
                    <span className="text-2xl font-extrabold text-gray-900 leading-none">{pendingTasksCount}</span>
                    <span className="text-[10px] font-bold text-gray-400 block mt-1">Pending Task</span>
                  </div>
                </div>

                {/* Card 3: Team Available */}
                <div className="bg-white rounded-2xl border border-[#EEEEEF] p-4 shadow-sm flex flex-col justify-between h-[110px]">
                  <div className="flex items-center justify-between w-full">
                    <div className="w-8 h-8 rounded-lg bg-[#E0F2FE] flex items-center justify-center text-blue-500 shrink-0">
                      <Users className="w-4.5 h-4.5" />
                    </div>
                    <span className="text-[10px] font-bold text-green-600 bg-green-50 px-1.5 py-0.5 rounded-md">● Live</span>
                  </div>
                  <div className="mt-2">
                    <span className="text-2xl font-extrabold text-gray-900 leading-none">{availableEmployeesCount}/{totalEmployeesCount}</span>
                    <span className="text-[10px] font-bold text-gray-400 block mt-1">Team Available</span>
                  </div>
                </div>

                {/* Card 4: Schedule Hours */}
                <div className="bg-white rounded-2xl border border-[#EEEEEF] p-4 shadow-sm flex flex-col justify-between h-[110px]">
                  <div className="flex items-center justify-between w-full">
                    <div className="w-8 h-8 rounded-lg bg-[#F3E5F5] flex items-center justify-center text-purple-500 shrink-0">
                      <Clock className="w-4.5 h-4.5" />
                    </div>
                    <span className="text-[10px] font-bold text-purple-600 bg-purple-50 px-1.5 py-0.5 rounded-md">this week</span>
                  </div>
                  <div className="mt-2">
                    <span className="text-2xl font-extrabold text-gray-900 leading-none">{totalScheduleHours} hrs</span>
                    <span className="text-[10px] font-bold text-gray-400 block mt-1">Schedule Hours</span>
                  </div>
                </div>
              </div>
            )}


            {/* Grid & Right Side Panel Layout */}
            <div className="gc-gridrow flex flex-col xl:flex-row gap-6 flex-1 min-w-0">

              {/* Calendar Grid Container */}
              <div onDoubleClick={handleBoardDoubleClick} className="calx-board flex-1 flex flex-col min-w-0 basis-0 bg-white rounded-[24px] border border-[#EEEEEF] shadow-sm p-4">

                {isMachinistPortalView && <div className="flex flex-col items-end gap-2">{searchEl}{toolbarEl}</div>}

                {/* Calendar Core Views */}
                <div key={view} className="cal-view flex-1 mt-2 min-h-[480px]">
                  {loading ? (
                    <div className="cal-skel-grid" role="status" aria-label="Loading calendar">
                      {Array.from({ length: 35 }, (_, i) => <span key={i} className="cal-shimmer" />)}
                    </div>
                  ) : view === "year" ? (
                    <YearView
                      anchor={anchorDate}
                      events={filteredByPeople}
                      onSelectDay={(d) => {
                        setSelectedDate(d);
                        setAnchorDate(d);
                        setView("day");
                      }}
                    />
                  ) : view === "month" ? (
                    <MonthGrid
                      anchor={anchorDate}
                      selected={selectedDate}
                      events={filteredByPeople}
                      onSelectDay={(d) => {
                        setSelectedDate(d);
                        clearTimeout(panelTimer.current);
                        // jis click ne panel band kiya, woh dobara na khole
                        if (!closedOutside.current) panelTimer.current = setTimeout(() => setPanelOpen(true), 220);
                        closedOutside.current = false;
                        setAnchorDate(d);
                      }}
                      onEventClick={selectEvent}
                      onEventHover={handleEventHover}
                      onMoreClick={(day, evs, rect) => {
                        setMoreDay({ day, events: evs, rect });
                      }}
                    />
                  ) : view === "agenda" ? (
                    <AgendaView anchor={anchorDate} events={filteredByPeople} onEventClick={selectEvent} />
                  ) : (
                    <WeekDayGrid
                      days={displayDays}
                      events={filteredByPeople}
                      singleColumn={view === "day" && dayCount === 1}
                      onSlotClick={handleSlotClick}
                      onEventClick={selectEvent}
                      onEventHover={handleEventHover}
                      onEventMove={
                        isMachinistPortalView
                          ? () => { }
                          : async (ev, day, startMin) => {
                            const date = formatDateKey(day);
                            const h = Math.floor(startMin / 60);
                            const m = startMin % 60;
                            const duration =
                              (new Date(ev.endAt).getTime() - new Date(ev.startAt).getTime()) / 60000 || 60;
                            const endMin = startMin + duration;
                            await handleSave({
                              type: ev.type,
                              title: ev.title,
                              date,
                              startTime: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`,
                              endTime: `${String(Math.floor(endMin / 60)).padStart(2, "0")}:${String(endMin % 60).padStart(2, "0")}`,
                            }, ev.id);
                          }}
                      onEventResize={
                        isMachinistPortalView
                          ? () => { }
                          : async (ev, endMin) => {
                            const day = new Date(ev.startAt);
                            const date = formatDateKey(day);
                            const start = new Date(ev.startAt);
                            await handleSave({
                              type: ev.type,
                              title: ev.title,
                              date,
                              startTime: `${String(start.getHours()).padStart(2, "0")}:${String(start.getMinutes()).padStart(2, "0")}`,
                              endTime: `${String(Math.floor(endMin / 60)).padStart(2, "0")}:${String(endMin % 60).padStart(2, "0")}`,
                            }, ev.id);
                          }}
                    />
                  )}
                </div>
              </div>

              {/* Right Side Info Panel */}
              <div className={`gc-drawer ${panelOpen ? "is-open" : ""}`}>
                <button type="button" className="gc-tab" aria-expanded={panelOpen} aria-label={panelOpen ? "Hide details panel" : "Show details panel"} onClick={() => setPanelOpen((o) => !o)}>
                  <ChevronRight />
                </button>
                <div className="gc-panel">
                  <EventSidebar
                event={allEvents.find((e) => e.id === hoverEvent?.id) ?? null}
                day={selectedDate}
                events={filteredByPeople}
                readOnly={isMachinistPortalView}
                onSelect={(ev) => {
                  selectEvent(ev);
                  // keepPanelOpen: going back to the day list must not close the panel
                  if (!ev) { clearTimeout(panelTimer.current); setPanelOpen(true); }
                }}
                openSignal={openSignal}
                onClose={() => { clearTimeout(panelTimer.current); setPanelOpen(false); }}
                onDayChange={(d) => { setSelectedDate(d); setAnchorDate(d); }}
                onEdit={openEdit}
                onComplete={handleComplete}
                onDelete={handleDelete}
                overview={
                  <CalendarRightPanel section="timeline"
                    onSelectDay={(d) => { setSelectedDate(d); setAnchorDate(d); }}
                    selectedDate={selectedDate}
                    events={filteredByPeople}
                    allEvents={allEvents}
                    onEventClick={selectEvent}
                    onViewChange={setView}
                    machinistMode={isMachinistPortalView}
                  />
                }
              />
                </div>
              </div>            </div>
            {!isMachinistPortalView && showInsights && (
              <div className="gc-team">
                <InsightsTabs
                  renderPanel={(group, tab) => {
                    if (group === "activity" || group === "deadlines") {
                      return (
                        <CalendarRightPanel
                          section={group}
                          loading={loading}
                          onSelectDay={(d) => { setSelectedDate(d); setAnchorDate(d); setShowInsights(false); }}
                          selectedDate={selectedDate}
                          events={filteredByPeople}
                          allEvents={allEvents}
                          onEventClick={(ev) => { setShowInsights(false); selectEvent(ev); }}
                          onViewChange={(v) => { setShowInsights(false); setView(v); }}
                        />
                      );
                    }
                    if (group === "heatmap") {
                      return <CalendarHeatmapCard events={filteredByPeople} anchor={anchorDate} loading={loading} />;
                    }
                    return (
                      <CalendarSidebar section="team"
                        only={tab === "availability" || tab === "people" ? tab : "categories"}
                        eventsLoading={loading}
                        anchor={anchorDate}
                        selected={selectedDate}
                        events={filteredByPeople}
                        allEvents={allEvents}
                        layers={layers}
                        onLayersChange={setLayers}
                        onSelectDay={(d) => { setSelectedDate(d); setAnchorDate(d); }}
                        onMonthChange={(d) => setAnchorDate(clampCalendarAnchor(d))}
                        onCreate={openCreate}
                        peopleSearch={peopleSearch}
                        onPeopleSearch={setPeopleSearch}
                      />
                    );
                  }}
                />
              </div>
            )}
            {isMachinistPortalView && (
              <div className="mt-4">
                <CalendarHeatmapCard events={filteredByPeople} anchor={anchorDate} loading={loading} />
              </div>
            )}

          </div>
        </div>
      </div>

      {/* Creation/Edit Modal */}
      <EventCreateModal
        open={modalOpen}
        initialType={modalType}
        initialDate={!editEvent && modalType === "absence" ? anchorDate : selectedDate}
        editEvent={editEvent}
        draftTitle={draftTitle}
        draftStart={draftStart}
        draftEnd={draftEnd}
        myTasks={myTasks}
        absenceOnly={isMachinistPortalView}
        events={filteredByPeople}
        onClose={() => {
          setModalOpen(false);
          setEditEvent(null);
        }}
        onSave={handleSave}
        onDelete={handleDelete}
      />

      {/* Popovers / Hover Popovers */}
      {!isMachinistPortalView && quickCreate && (
        <QuickCreatePopover
          anchor={quickCreate.rect}
          startAt={quickCreate.start.toISOString()}
          endAt={quickCreate.end.toISOString()}
          onSave={saveQuickEvent}
          onMore={(title) => {
            setDraftTitle(title);
            setDraftStart(quickCreate.start);
            setDraftEnd(quickCreate.end);
            setQuickCreate(null);
            setModalOpen(true);
          }}
          onClose={() => setQuickCreate(null)}
        />
      )}

      {moreDay && (
        <DayMorePopover
          day={moreDay.day}
          events={moreDay.events}
          anchor={moreDay.rect}
          onClose={() => setMoreDay(null)}
          onEventClick={(ev) => {
            setMoreDay(null);
            selectEvent(ev);
          }}
        />
      )}
      </TagGatedSection>
    </LayoutComponent>
  );
};
export default CalendarView;
