import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Cpu,
  FileText,
  Loader2,
  Maximize2,
  Minimize2,
  PanelRight,
  Play,
  RefreshCw,
  Search,
  Video,
  Volume2,
} from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
import { useScheduling } from "../../hooks/useScheduling";
import { useWakeLock } from "../../hooks/useWakeLock";
import { useKioskTokenRefresh } from "../../hooks/useKioskTokenRefresh";
import { useScheduledKioskReload } from "../../hooks/useScheduledKioskReload";
import { useSchedulingKioskRefresh } from "../../hooks/useSchedulingKioskRefresh";
import { useSchedulingTrendHistory } from "../../hooks/useSchedulingTrendHistory";
import { SchedulingKanbanBoard } from "../../components/scheduling/SchedulingKanbanBoard";
import { CompletedJobsBoard } from "../../components/scheduling/CompletedJobsBoard";
import { UnassignedJobsDrawer } from "../../components/scheduling/UnassignedJobsDrawer";
import { schedulingService } from "../../api/schedulingService";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import type { SchedulingCategory } from "../../types/scheduling.types";
import { filterAssignmentsForSchedulingBoard, productionJobKey } from "../../lib/schedulingBoardFilters";
import { useSchedulingEventSounds, playSchedulingOpCreatedSound } from "../../hooks/useSchedulingEventSounds";
import { SchedulingSoundSettingsPanel } from "../../components/scheduling/SchedulingSoundSettingsPanel";
import { SchedulingSoundUnlockOverlay } from "../../components/scheduling/SchedulingSoundUnlockOverlay";
import { NotificationBellButton } from "../../components/notifications/NotificationBellButton";
import { isSchedulingAudioUnlocked, unlockSchedulingAudio } from "../../lib/schedulingAudio";

export type SchedulingPageVariant = "default" | "live";

const CATEGORIES: { key: SchedulingCategory; label: string }[] = [
  { key: "machine", label: "Machines" },
  { key: "process", label: "Processes" },
  { key: "subcontractor", label: "Subcontractors" },
];

const AUTO_REFRESH_KEY = "schedulingAutoRefresh";

function CompletedOnlyToggle({
  active,
  onChange,
  compact = false,
}: {
  active: boolean;
  onChange: (next: boolean) => void;
  compact?: boolean;
}) {
  return (
    <label
      className={`inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white font-semibold text-gray-700 cursor-pointer select-none ${
        compact ? "px-3 py-1.5 text-xs" : "px-3 py-2 text-sm"
      }`}
    >
      <button
        type="button"
        role="switch"
        aria-checked={active}
        onClick={() => onChange(!active)}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
          active ? "bg-[#A00000]" : "bg-gray-300"
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
            active ? "translate-x-[18px]" : "translate-x-[3px]"
          }`}
        />
      </button>
      Completed only
    </label>
  );
}

export const Scheduling: React.FC<{ variant?: SchedulingPageVariant }> = ({ variant = "default" }) => {
  const isLiveBoard = variant === "live";
  const navigate = useNavigate();
  // Completed archive needs completed cards; the live board loads active ones only.
  const [showCompleted, setShowCompleted] = useState(false);
  const {
    loading,
    error,
    machines,
    assignments,
    subcontractAssignments,
    unassigned,
    stats,
    refetch,
    patchMachine,
    optimisticReorder,
    optimisticMoveToMachine,
    optimisticUnassign,
  } = useScheduling(showCompleted);
  const [category, setCategory] = useState<SchedulingCategory>("machine");
  const [search, setSearch] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [showSummaryMetrics, setShowSummaryMetrics] = useState(false);
  const [allJobsExpanded, setAllJobsExpanded] = useState(false);
  /** Wired for future DnD; also set true while assign/unassign is mid-flight. */
  const [isDragInProgress, setIsDragInProgress] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(() => {
    try {
      return localStorage.getItem(AUTO_REFRESH_KEY) !== "0";
    } catch {
      return true;
    }
  });
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date | null>(null);
  const [audioReady, setAudioReady] = useState(() => isSchedulingAudioUnlocked());

  const { recordSnapshot } = useSchedulingTrendHistory(stats);

  // Kiosk resilience (dedicated Scheduling tablet)
  useWakeLock(true);
  useKioskTokenRefresh(true);
  useScheduledKioskReload(3, true);

  const rawCategoryAssignments = useMemo(() => {
    return category === "subcontractor" ? subcontractAssignments : assignments;
  }, [category, subcontractAssignments, assignments]);

  /** Full merged pool (machine + subcontract) — used by CompletedJobsBoard so it can
   * reconstruct the complete routing path across all operation types. */
  const allCombinedAssignments = useMemo(() => {
    const seen = new Set<number>();
    const merged: typeof assignments = [];
    for (const a of [...assignments, ...subcontractAssignments]) {
      if (!seen.has(a.id)) { seen.add(a.id); merged.push(a); }
    }
    return merged;
  }, [assignments, subcontractAssignments]);

  /**
   * Set of productionJobKey strings that have at least one operation in the
   * current category. Used to filter the Completed Jobs archive per-tab so
   * each tab only shows jobs that touched that category.
   *
   * - Subcontractors: jobs present in subcontractAssignments
   * - Machines / Processes: jobs whose machine_id maps to a machine in that category
   */
  const categoryJobKeys = useMemo(() => {
    if (category === "subcontractor") {
      return new Set(subcontractAssignments.map((a) => productionJobKey(a)));
    }
    const categoryMachineIds = new Set(
      machines
        .filter((m) => (m.category || "machine") === category)
        .map((m) => m.id)
    );
    return new Set(
      assignments
        .filter((a) => categoryMachineIds.has(a.machine_id))
        .map((a) => productionJobKey(a))
    );
  }, [category, machines, assignments, subcontractAssignments]);

  const boardAssignments = useMemo(() => {
    // Completed Jobs archive uses the full combined pool so mixed-category jobs
    // (some machine ops + some subcontract ops) are correctly evaluated, but we
    // restrict results to jobs that actually touched the active category.
    const source = showCompleted ? allCombinedAssignments : rawCategoryAssignments;
    return filterAssignmentsForSchedulingBoard(source, {
      category,
      showCompleted,
      allAssignments: allCombinedAssignments,
      categoryJobKeys: showCompleted ? categoryJobKeys : undefined,
    });
  }, [rawCategoryAssignments, allCombinedAssignments, category, showCompleted, categoryJobKeys]);

  const filteredAssignments = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return boardAssignments;
    return boardAssignments.filter((a) => {
      const hay = [
        a.machine_name,
        a.item?.item_title,
        a.sales_order?.customer_name,
        a.operation_name,
        String(a.job_id),
        a.job?.job_number,
        a.parent_job_id != null ? String(a.parent_job_id) : "",
        a.switched_part_label,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [boardAssignments, search]);

  useEffect(() => {
    try {
      localStorage.setItem(AUTO_REFRESH_KEY, autoRefresh ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [autoRefresh]);

  const quietRefresh = useCallback(async () => {
    await refetch({ quiet: true });
    setLastRefreshedAt(new Date());
  }, [refetch]);

  const { secondsLeft, resetCountdown } = useSchedulingKioskRefresh(
    async () => {
      await quietRefresh();
    },
    isDragInProgress,
    autoRefresh && !loading,
    30_000
  );

  const soundAlertsActive = audioReady;
  useSchedulingEventSounds(soundAlertsActive, assignments, subcontractAssignments);

  // Capture KPI trend after each successful data snapshot
  useEffect(() => {
    if (loading) return;
    recordSnapshot(stats);
    setLastRefreshedAt((prev) => prev ?? new Date());
  }, [loading, stats.machines, stats.assignments, stats.running, stats.unassigned, recordSnapshot]);

  const toggleFullScreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullScreen(true);
      } else {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        }
        setIsFullScreen(false);
      }
    } catch (e) {
      console.error("Fullscreen error:", e);
      setIsFullScreen((prev) => !prev);
    }
  };

  useEffect(() => {
    const handleFSChange = () => {
      setIsFullScreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", handleFSChange);
    return () => document.removeEventListener("fullscreenchange", handleFSChange);
  }, []);

  useEffect(() => {
    if (!isLiveBoard) return;
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }, [isLiveBoard]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setIsDragInProgress(true);
    try {
      await quietRefresh();
      resetCountdown();
      toast.success("Schedule refreshed");
    } finally {
      setIsDragInProgress(false);
      setRefreshing(false);
    }
  };

  const handleUnassign = (id: number) => {
    showConfirmModal({
      title: "Remove this assignment?",
      message: "The job will return to the unassigned pool.",
      confirmText: "Unassign",
      cancelText: "Cancel",
      type: "danger",
      onConfirm: async () => {
        setIsDragInProgress(true);
        try {
          if (id >= 90000) {
            optimisticUnassign(id);
            toast.success("Assignment removed");
            return;
          }
          await schedulingService.unassign(id);
          toast.success("Assignment removed");
          await quietRefresh();
        } catch (err: any) {
          toast.error(err?.response?.data?.message || "Failed to unassign");
        } finally {
          setIsDragInProgress(false);
        }
      },
    });
  };

  if (loading) {
    const loader = (
      <div className="flex items-center justify-center h-full min-h-[50vh] p-12">
        <Loader2 className="w-10 h-10 text-[#A00000] animate-spin" />
      </div>
    );
    return isLiveBoard ? <div className="min-h-screen bg-[#F8F9FA]">{loader}</div> : <DashboardLayout hideHeader>{loader}</DashboardLayout>;
  }

  if (error) {
    const errBlock = (
      <div className="flex flex-col items-center justify-center h-full min-h-[50vh] p-12 text-center max-w-lg mx-auto">
        <p className="text-lg font-semibold text-gray-900 mb-2">Could not load scheduling</p>
        <p className="text-sm text-gray-500 mb-6">{error}</p>
        <button
          type="button"
          onClick={() => refetch()}
          className="px-5 py-2.5 bg-[#A00000] text-white rounded-full text-sm font-semibold"
        >
          Retry
        </button>
      </div>
    );
    return isLiveBoard ? <div className="min-h-screen bg-[#F8F9FA]">{errBlock}</div> : <DashboardLayout hideHeader>{errBlock}</DashboardLayout>;
  }

  const liveBoardToolbar = (
    <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-gray-200 shadow-sm shrink-0">
      <div>
        <h1 className="text-xl font-bold text-gray-900 tracking-tight">Scheduling — Live board</h1>
        <p className="text-xs text-gray-500">Display mode · sounds on · read-only</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1.5 p-1 bg-gray-100/70 rounded-full border border-gray-200/60">
          {CATEGORIES.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setCategory(tab.key)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                category === tab.key ? "bg-[#8B0000] text-white" : "text-gray-600 hover:bg-gray-200/60"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <CompletedOnlyToggle active={showCompleted} onChange={setShowCompleted} compact />
        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={autoRefresh}
            onChange={(e) => setAutoRefresh(e.target.checked)}
            className="rounded border-gray-300 text-[#8B0000] focus:ring-[#8B0000]"
          />
          <RefreshCw className={`w-3.5 h-3.5 ${autoRefresh ? "text-[#8B0000]" : "text-gray-400"}`} />
          Auto-refresh (30s)
        </label>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search jobs..."
          className="rounded-xl border border-gray-200 bg-white px-3.5 py-1.5 text-xs w-full sm:w-48 focus:border-[#8B0000] focus:outline-none"
        />
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-gray-200 bg-white rounded-xl text-xs font-semibold hover:bg-gray-50 text-gray-700"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </button>
        {!audioReady && (
          <button
            type="button"
            onClick={async () => {
              if (await unlockSchedulingAudio()) setAudioReady(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-amber-200 bg-amber-50 rounded-xl text-xs font-semibold text-amber-900"
          >
            <Volume2 className="w-3.5 h-3.5" />
            Enable sound
          </button>
        )}
        <SchedulingSoundSettingsPanel compact />
        <button
          type="button"
          onClick={toggleFullScreen}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-gray-200 bg-white rounded-xl text-xs font-semibold hover:bg-gray-50 text-gray-700 cursor-pointer"
        >
          {isFullScreen ? (
            <Minimize2 className="w-3.5 h-3.5 text-gray-500" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5 text-gray-500" />
          )}
          <span>{isFullScreen ? "Exit Full" : "Full Screen"}</span>
        </button>
      </div>
    </div>
  );

  if (isLiveBoard) {
    return (
      <>
        <SchedulingSoundUnlockOverlay
          required={!audioReady}
          onUnlocked={() => {
            setAudioReady(true);
            if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
              document.documentElement.requestFullscreen().catch(() => {});
            }
          }}
        />
        <div className="min-h-screen bg-[#F8F9FA] p-4 md:p-6 flex flex-col gap-4">
          {liveBoardToolbar}
          {autoRefresh && lastRefreshedAt && (
            <p className="text-[11px] text-emerald-700 font-medium flex items-center gap-1.5 px-1">
              Live · next refresh in {secondsLeft}s · updated{" "}
              {lastRefreshedAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </p>
          )}
          <div className="flex-1 min-h-0">
            {showCompleted ? (
              <CompletedJobsBoard
                assignments={filteredAssignments}
                allAssignments={allCombinedAssignments}
                searchQuery={search}
                onAssignmentsChanged={quietRefresh}
              />
            ) : (
              <SchedulingKanbanBoard
                machines={machines}
                assignments={filteredAssignments}
                allAssignments={rawCategoryAssignments}
                category={category}
                readOnly
              />
            )}
          </div>
        </div>
      </>
    );
  }

  return (
    <DashboardLayout hideHeader disableScroll>
      <TagGatedSection entityType="scheduling" sectionKey="job_schedule_assignments">
      <div className="flex flex-col w-full h-screen bg-[#F8FAFC] overflow-hidden">
        {/* Top Page Header matching Quotation / SO style */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 lg:px-7 py-3.5 bg-white border-b border-gray-200/80 shrink-0">
          <div>
            <h1 className="text-[22px] sm:text-[24px] font-bold text-[#111827] tracking-tight leading-tight">
              Machine Scheduling
            </h1>
            <p className="text-[12.5px] text-gray-500 mt-0.5 leading-snug">
              Shop floor scheduling, resource allocation & live status
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <NotificationBellButton />
          </div>
        </div>
        {/* Top Secondary Toolbar matching Replica Design */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-2.5 border-b border-gray-100 bg-white shrink-0">
          {/* Left Side: Category tabs & Live refresh indicator */}
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-1">
              {CATEGORIES.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setCategory(tab.key)}
                  className={`px-3.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    category === tab.key
                      ? "bg-[#990000] text-white"
                      : "text-gray-700 hover:text-gray-900 hover:bg-gray-50"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {autoRefresh && (
              <div className="flex items-center gap-1.5 text-xs text-gray-500 ml-2 select-none">
                <span className="w-2 h-2 rounded-full bg-[#10B981] inline-block animate-pulse" />
                <span>Live · 30s auto-refresh in {secondsLeft}s</span>
              </div>
            )}
          </div>

          {/* Right Side Controls */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Search Input */}
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search jobs, customers, machines..."
                className="pl-8 pr-2.5 py-1.5 bg-white border border-gray-200 rounded-md text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-gray-400 w-40 sm:w-52 transition-all shadow-2xs"
              />
            </div>

            {/* Completed only Switch */}
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-xs text-gray-700 font-medium">
              <button
                type="button"
                role="switch"
                aria-checked={showCompleted}
                onClick={() => setShowCompleted(!showCompleted)}
                className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                  showCompleted ? "bg-[#990000]" : "bg-gray-300"
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                    showCompleted ? "translate-x-3.5" : "translate-x-0.5"
                  }`}
                />
              </button>
              <span>Completed only</span>
            </label>

            {/* Auto-refresh (30s) Checkbox */}
            <label className="inline-flex items-center gap-1 cursor-pointer select-none text-xs text-gray-700 font-medium">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="w-3.5 h-3.5 rounded text-[#10B981] focus:ring-[#10B981] border-gray-300 accent-[#10B981] cursor-pointer"
              />
              <span>Auto-refresh (30s)</span>
            </label>

            {/* + Add Resource Button */}
            <button
              type="button"
              onClick={() => navigate(`/scheduling/machines/add?category=${category}`)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-gray-200 rounded-md text-xs font-medium text-gray-700 hover:bg-gray-50 transition-colors shadow-2xs cursor-pointer"
            >
              <span>+ Add Resource</span>
            </button>

            {/* Live board Button */}
            <button
              type="button"
              onClick={() => {
                const w = window.screen.availWidth;
                const h = window.screen.availHeight;
                window.open(
                  "/app/scheduling/live",
                  "_blank",
                  `popup=yes,width=${w},height=${h},left=0,top=0,noopener,noreferrer`
                );
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-gray-200 rounded-md text-xs font-medium text-[#DC2626] hover:bg-red-50/40 transition-colors shadow-2xs cursor-pointer"
            >
              <Video className="w-3.5 h-3.5 text-[#DC2626]" />
              <span>Live board</span>
            </button>

            {/* Sounds Panel */}
            <SchedulingSoundSettingsPanel compact />

            {/* Full Screen Button */}
            <button
              type="button"
              onClick={toggleFullScreen}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-gray-200 rounded-md text-xs font-medium text-gray-700 hover:bg-gray-50 transition-colors shadow-2xs cursor-pointer"
            >
              {isFullScreen ? (
                <Minimize2 className="w-3.5 h-3.5 text-gray-500" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5 text-gray-500" />
              )}
              <span>{isFullScreen ? "Exit Full" : "Full Screen"}</span>
            </button>

            {/* Expand All / Collapse All Button (Kanban board only) */}
            {!showCompleted && (
              <button
                type="button"
                onClick={() => setAllJobsExpanded((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-gray-200 rounded-md text-xs font-medium text-gray-700 hover:bg-gray-50 transition-colors shadow-2xs cursor-pointer select-none"
                title={allJobsExpanded ? "Collapse all job cards" : "Expand all job cards"}
              >
                {allJobsExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5 text-gray-500" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-gray-500" />
                )}
                <span>{allJobsExpanded ? "Collapse All" : "Expand All"}</span>
              </button>
            )}

            {/* Summary Metrics Toggle Button */}
            <button
              type="button"
              onClick={() => setShowSummaryMetrics((prev) => !prev)}
              title="Toggle Summary Metrics"
              className={`p-1.5 bg-white border rounded-md transition-colors shadow-2xs cursor-pointer ${
                showSummaryMetrics
                  ? "border-[#990000] text-[#990000] bg-red-50/30"
                  : "border-gray-200 text-gray-600 hover:bg-gray-50"
              }`}
            >
              <PanelRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Board Content & Summary Drawer */}
        <div className="flex-1 flex min-w-0 p-4 sm:p-5 gap-4 overflow-hidden relative bg-white">
          {/* Columns View */}
          <div className="flex-1 min-w-0 h-full overflow-hidden flex flex-col">
            {showCompleted ? (
              <CompletedJobsBoard
                assignments={filteredAssignments}
                allAssignments={allCombinedAssignments}
                searchQuery={search}
                onAssignmentsChanged={quietRefresh}
              />
            ) : (
              <SchedulingKanbanBoard
                machines={machines}
                assignments={filteredAssignments}
                allAssignments={rawCategoryAssignments}
                category={category}
                onUnassign={handleUnassign}
                onMachineUpdated={patchMachine}
                onAssignmentsChanged={quietRefresh}
                onOptimisticReorder={optimisticReorder}
                onOptimisticMoveToMachine={optimisticMoveToMachine}
                onDragStateChange={setIsDragInProgress}
                playMoveSoundOnDrop={soundAlertsActive}
                allJobsExpanded={allJobsExpanded}
              />
            )}
          </div>

          {/* SUMMARY METRICS Drawer (Image 2) */}
          {showSummaryMetrics && (
            <div className="w-[250px] shrink-0 bg-white rounded-2xl border border-gray-200/80 p-3 shadow-md space-y-2.5 self-start animate-in slide-in-from-right duration-200 z-10 max-h-full overflow-y-auto [scrollbar-width:thin]">
              <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-gray-800 tracking-wider">
                <span className="w-2 h-2 rounded-full bg-[#10B981]" />
                <span>SUMMARY METRICS</span>
              </div>

              {/* Card 1 */}
              <div className="rounded-xl border border-gray-100 bg-white p-2.5 shadow-2xs space-y-1">
                <div className="flex items-center justify-between">
                  <div className="w-6 h-6 rounded-full bg-red-50 flex items-center justify-center text-[#DC2626]">
                    <Cpu className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-[9.5px] font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full">
                    +32%
                  </span>
                </div>
                <div>
                  <p className="text-[11px] text-gray-600 font-medium">Production resources</p>
                  <p className="text-xl font-bold text-gray-900 leading-tight mt-0.5">
                    {stats.machines ?? 0}
                  </p>
                  <p className="text-[10px] text-gray-400 mt-0.5">Machines · processes · subs</p>
                </div>
              </div>

              {/* Card 2 */}
              <div className="rounded-xl border border-gray-100 bg-white p-2.5 shadow-2xs space-y-1">
                <div className="flex items-center justify-between">
                  <div className="w-6 h-6 rounded-full bg-blue-50 flex items-center justify-center text-blue-600">
                    <FileText className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-[9.5px] font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full">
                    Active
                  </span>
                </div>
                <div>
                  <p className="text-[11px] text-gray-600 font-medium">Scheduled operations</p>
                  <p className="text-xl font-bold text-gray-900 leading-tight mt-0.5">
                    {stats.assignments ?? 0}
                  </p>
                  <p className="text-[10px] text-gray-400 mt-0.5">Active queue pipeline</p>
                </div>
              </div>

              {/* Card 3 */}
              <div className="rounded-xl border border-gray-100 bg-white p-2.5 shadow-2xs space-y-1">
                <div className="flex items-center justify-between">
                  <div className="w-6 h-6 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600">
                    <Play className="w-3 h-3 fill-current" />
                  </div>
                  <span className="text-[9.5px] font-semibold text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-full">
                    {stats.running ? "Live" : "0"}
                  </span>
                </div>
                <div>
                  <p className="text-[11px] text-gray-600 font-medium">Running or paused</p>
                  <p className="text-xl font-bold text-gray-900 leading-tight mt-0.5">
                    {stats.running ?? 0}
                  </p>
                  <p className="text-[10px] text-gray-400 mt-0.5">Shop floor activity</p>
                </div>
              </div>

              {/* Card 4 */}
              <div
                onClick={() => setDrawerOpen(true)}
                className="rounded-xl border border-gray-100 bg-white p-2.5 shadow-2xs space-y-1 cursor-pointer hover:border-amber-200 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div className="w-6 h-6 rounded-full bg-amber-50 flex items-center justify-center text-amber-600">
                    <AlertTriangle className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-[9.5px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded-full">
                    Queue
                  </span>
                </div>
                <div>
                  <p className="text-[11px] text-gray-600 font-medium">Awaiting machine</p>
                  <p className="text-xl font-bold text-gray-900 leading-tight mt-0.5">
                    {stats.unassigned ?? 0}
                  </p>
                  <p className="text-[10px] text-gray-400 mt-0.5">Unassigned queue</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Native Full Screen Mode Modal Overlay */}
      {isFullScreen && (
        <div className="fixed inset-0 z-[99999] w-screen h-screen bg-[#F8F9FA] p-6 flex flex-col space-y-4 overflow-hidden animate-in fade-in duration-200">
          <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-gray-200 shadow-sm shrink-0">
            <div>
              <h2 className="text-xl font-bold text-gray-900 tracking-tight">
                Scheduling Board — <span className="capitalize">{category}s</span>
              </h2>
              <p className="text-xs text-gray-500">Full screen shop floor monitoring & queue control</p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex gap-1.5 p-1 bg-gray-100/70 rounded-full border border-gray-200/60">
                {CATEGORIES.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setCategory(tab.key)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                      category === tab.key ? "bg-[#8B0000] text-white" : "text-gray-600 hover:bg-gray-200/60"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <CompletedOnlyToggle active={showCompleted} onChange={setShowCompleted} compact />
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoRefresh}
                  onChange={(e) => setAutoRefresh(e.target.checked)}
                  className="rounded border-gray-300 text-[#8B0000] focus:ring-[#8B0000]"
                />
                <RefreshCw className={`w-3.5 h-3.5 ${autoRefresh ? "text-[#8B0000]" : "text-gray-400"}`} />
                Auto-refresh (30s)
              </label>

              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search jobs..."
                className="rounded-xl border border-gray-200 bg-white px-3.5 py-1.5 text-xs w-full sm:w-48 focus:border-[#8B0000] focus:outline-none"
              />

              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-gray-200 bg-white rounded-xl text-xs font-semibold hover:bg-gray-50 text-gray-700"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
                Refresh
              </button>

              {!audioReady && (
                <button
                  type="button"
                  onClick={async () => {
                    if (await unlockSchedulingAudio()) setAudioReady(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-amber-200 bg-amber-50 rounded-xl text-xs font-semibold text-amber-900"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Enable sound alerts
                </button>
              )}
              <SchedulingSoundSettingsPanel compact />

              <button
                type="button"
                onClick={toggleFullScreen}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#8B0000] hover:bg-[#730000] text-white rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                Exit Full Screen
              </button>
            </div>
          </div>

          {autoRefresh && lastRefreshedAt && (
            <div className="flex items-center gap-2 text-xs text-emerald-700 font-medium px-3 py-1.5 bg-emerald-50/80 rounded-xl border border-emerald-100/80 shrink-0">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              Live · 30s auto-refresh in {secondsLeft}s · last updated{" "}
              {lastRefreshedAt.toLocaleTimeString("en-GB", {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })}
            </div>
          )}

          <div className="flex-1 overflow-y-auto bg-white p-4 rounded-2xl border border-gray-200 shadow-sm flex flex-col">
            {showCompleted ? (
              <CompletedJobsBoard
                assignments={filteredAssignments}
                allAssignments={allCombinedAssignments}
                searchQuery={search}
                onAssignmentsChanged={quietRefresh}
              />
            ) : (
              <SchedulingKanbanBoard
                machines={machines}
                assignments={filteredAssignments}
                allAssignments={rawCategoryAssignments}
                category={category}
                onUnassign={handleUnassign}
                onMachineUpdated={patchMachine}
                onAssignmentsChanged={quietRefresh}
                onOptimisticReorder={optimisticReorder}
                onOptimisticMoveToMachine={optimisticMoveToMachine}
                onDragStateChange={setIsDragInProgress}
                playMoveSoundOnDrop={soundAlertsActive}
                allJobsExpanded={allJobsExpanded}
              />
            )}
          </div>
        </div>
      )}

      <UnassignedJobsDrawer
        open={drawerOpen}
        jobs={unassigned}
        machines={machines.filter(
          (m) =>
            (m.category || "machine") === category &&
            m.isActive !== false &&
            m.status !== "retired" &&
            m.status !== "inactive"
        )}
        onClose={() => setDrawerOpen(false)}
        onAssigned={async () => {
          setIsDragInProgress(true);
          try {
            await quietRefresh();
            setDrawerOpen(false);
            if (soundAlertsActive) playSchedulingOpCreatedSound();
          } finally {
            setIsDragInProgress(false);
          }
        }}
      />
      </TagGatedSection>
    </DashboardLayout>
  );
};
