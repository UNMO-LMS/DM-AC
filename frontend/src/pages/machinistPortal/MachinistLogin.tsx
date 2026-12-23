import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Grid3X3, Layers, LayoutList } from "lucide-react";
import { machinistPortalService } from "../../api/machinistPortalService";
import { normalizeEntityImageUrl } from "../../components/shared/EntityAvatar";
import { queueLoginSuccessToast } from "../../lib/appToast";
import type { CardItem, LoginKind, Status, View } from "./shopFloor/types";
import { COPYRIGHT, STATUS_LABEL, STATUS_ORDER, UPDATED_LABEL, VIEW_TEXT } from "./shopFloor/data";
import { Header } from "./shopFloor/Header";
import { ItemCard } from "./shopFloor/ItemCard";
import { FadeText } from "./shopFloor/FadeText";
import { StatusIcon } from "./shopFloor/StatusIcon";
import { LoginPanel } from "./shopFloor/LoginPanel";
import { storeTerminalSession } from "./shopFloor/terminalSession";
import "./shopFloor/machinistShopFloor.css";
import { StatusFilter } from "./shopFloor/StatusFilter";

function readView(): View {
  return window.location.hash === "#/processes" ? "processes" : "machines";
}

type ShopFloorApiItem = {
  id: number;
  name: string;
  subtitle?: string | null;
  category: "machine" | "process" | string;
  status: Status;
  statusHint?: "first_off" | "paused" | "setup" | "queued" | null;
  imageUrl?: string | null;
  jobText?: string | null;
  percent?: number | null;
  note?: string | null;
  machine_setup_activity?: {
    job_label: string;
    machine_busy: boolean;
    setup_timer_running: boolean;
    run_timer_running: boolean;
    active_operator_name: string | null;
  } | null;
  barPercent?: number | null;
  personName?: string | null;
  personInitials?: string | null;
  footerKind?: "timer" | "text";
  timerBaseSeconds?: number | null;
  footerText?: string | null;
  footerAccent?: boolean;
  activeAssignmentId?: number | null;
};

function mapApiItem(raw: ShopFloorApiItem): CardItem {
  const initials =
    raw.personInitials ||
    (raw.personName
      ? raw.personName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((p) => p[0]!.toUpperCase())
          .join("")
      : undefined);

  return {
    id: String(raw.id),
    machineId: raw.id,
    name: raw.name,
    subtitle: raw.subtitle || (raw.category === "process" ? "Process" : "Machine"),
    status: raw.status,
    statusHint: raw.statusHint ?? null,
    image: normalizeEntityImageUrl(raw.imageUrl) || "/app/images/ampracore-icon.png",
    jobText: raw.jobText || undefined,
    percent: raw.percent ?? undefined,
    note: raw.note || undefined,
    barPercent: Math.max(0, Math.min(100, Number(raw.barPercent ?? raw.percent ?? 0))),
    person: raw.personName ? { name: raw.personName, initials: initials || "--" } : undefined,
    personFallback: "Unassigned",
    footer:
      raw.footerKind === "timer"
        ? { kind: "timer", baseSeconds: Math.max(0, Number(raw.timerBaseSeconds ?? 0)) }
        : { kind: "text", text: raw.footerText || "Idle", accent: !!raw.footerAccent },
    activeAssignmentId: raw.activeAssignmentId ?? null,
  };
}

export const MachinistLogin: React.FC = () => {
  const navigate = useNavigate();
  const [view, setView] = useState<View>(readView);
  const [machines, setMachines] = useState<CardItem[]>([]);
  const [processes, setProcesses] = useState<CardItem[]>([]);
  const [machineId, setMachineId] = useState<string | null>(null);
  const [processId, setProcessId] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [layout, setLayout] = useState<"stack" | "grid" | "list">(() => {
    const saved = window.localStorage.getItem("mp-layout");
    return saved === "stack" || saved === "list" ? saved : "grid";
  }); /* layout-toggle */
  const [activeIndex, setActiveIndex] = useState(0);
  const swiped = useRef(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);

  const loadFloor = useCallback(async () => {
    try {
      const data = await machinistPortalService.getShopFloor();
      setMachines((data.machines || []).map((item) => mapApiItem(item as ShopFloorApiItem)));
      setProcesses((data.processes || []).map((item) => mapApiItem(item as ShopFloorApiItem)));
      setLoadError(null);
      setTick(0);
      setHasLoaded(true);
    } catch (err: any) {
      setLoadError(err?.response?.data?.message || err?.message || "Failed to load shop floor");
    }
  }, []);

  useEffect(() => {
    void loadFloor();
    const poll = window.setInterval(() => void loadFloor(), 15000);
    return () => window.clearInterval(poll);
  }, [loadFloor]);

  useEffect(() => {
    const onHash = () => setView(readView());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    setFocusedId(null);
  }, [view]);

  useEffect(() => {
    const t = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, []);

  const items = view === "machines" ? machines : processes;
  const selectedId = view === "machines" ? machineId : processId;
  const setSelectedId = view === "machines" ? setMachineId : setProcessId;
  const selected: CardItem | null = items.find((i) => i.id === selectedId) ?? null;

  const [statusFilter, setStatusFilter] = useState<Status[]>([]);
  const visibleItems = useMemo(() => {
    const match = items.filter((i) => i.id === focusedId);
    if (match.length) return match;
    return statusFilter.length ? items.filter((i) => statusFilter.includes(i.status)) : items;
  }, [items, focusedId, statusFilter]);

  const isFiltered = focusedId !== null && visibleItems.length < items.length;

  const handleSelect = useCallback(
    (id: string) => {
      const next = id === selectedId ? null : id;
      setSelectedId(next);
      if (next && window.matchMedia("(max-width: 1023px)").matches) {
        window.setTimeout(() => {
          panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 50);
      }
    },
    [selectedId, setSelectedId],
  );

  const handleSearchSelect = useCallback((id: string) => {
    setFocusedId(id);
  }, []);

  const handleBack = useCallback(() => setFocusedId(null), []);

  const handleLogin = useCallback(
    async (kind: LoginKind, pin: string, item: CardItem | null): Promise<string> => {
      if (kind === "admin") {
        navigate("/login");
        return "";
      }
      if (!item) return "Select a workcenter first.";

      const data = await machinistPortalService.loginTerminal(pin, item.machineId);
      if (data.ok === false) {
        throw new Error(data.message || "Invalid PIN");
      }

      const expiresAt =
        typeof data.expiresAt === "number"
          ? data.expiresAt
          : Date.now() + 5 * 60 * 1000;
      storeTerminalSession(item.machineId, expiresAt);
      queueLoginSuccessToast(data.user?.fullName);

      if (data.redirect === "operation" && data.activeAssignmentId) {
        navigate(`/machinist-portal/operations/${data.activeAssignmentId}`);
      } else {
        navigate(`/machinist-portal/dashboard?machineId=${item.machineId}`);
      }
      return "Login successful";
    },
    [navigate],
  );

  const counts = useMemo(() => {
    const c: Record<Status, number> = { running: 0, waiting: 0, pending: 0, available: 0, down: 0 };
    items.forEach((i) => {
      c[i.status] += 1;
    });
    return c;
  }, [items]);

  const text = VIEW_TEXT[view];

  return (
    <div className="machinist-shop-floor">
      <div className="app">
      <main className="floor">
        <Header view={view} items={items} onSelect={handleSearchSelect} onClearSearch={handleBack} />

        {loadError && (
          <p className="login__msg" role="alert" style={{ padding: "0 1rem" }}>
            {loadError}
          </p>
        )}

        <div className="floor__tools">
          <StatusFilter value={statusFilter} counts={counts} onChange={setStatusFilter} />
          <span className="updated">
            <span className="livedot" aria-hidden="true" />
            {UPDATED_LABEL}
          </span>
          <ul className="legend">
            {STATUS_ORDER.map((s) => (
              <li key={s}>
                <StatusIcon status={s} />
                {STATUS_LABEL[s]}
              </li>
            ))}
          </ul>
          <div className="layouttoggle" role="group" aria-label="Card layout">
            {(["stack", "grid", "list"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                className={`layouttoggle__btn${layout === mode ? " is-active" : ""}`}
                aria-pressed={layout === mode}
                aria-label={`${mode} layout`}
                onClick={() => {
                  setLayout(mode);
                  window.localStorage.setItem("mp-layout", mode);
                }}
              >
                {mode === "stack" ? <Layers size={16} /> : mode === "grid" ? <Grid3X3 size={16} /> : <LayoutList size={16} />}
              </button>
            ))}
          </div>
        </div>
        {statusFilter.length > 0 && visibleItems.length === 0 && (
          <p className="statusfilter__empty">No {text.nounTitle.toLowerCase()} matches this filter.</p>
        )}

        <ol className="guide" aria-label="Login steps">
          <li className={selected ? "is-done" : "is-now"} aria-current={selected ? undefined : "step"}>
            <span className="guide__num">1</span>
            <FadeText text={selected ? `${selected.name} selected` : `Click your ${text.noun} card below`} />
          </li>
          <li className={selected ? "is-now" : ""} aria-current={selected ? "step" : undefined}>
            <span className="guide__num">2</span>
            Enter your PIN on the login panel
          </li>
        </ol>

        {isFiltered && (
          <button type="button" className="backbtn" onClick={handleBack}>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
            Back to all {view === "machines" ? "machines" : "processes"}
          </button>
        )}

        <motion.section
          key={view}
          className={`grid grid--${layout}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          aria-label={text.nounTitle + "s"}
        >
          {!hasLoaded &&
            !loadError &&
            Array.from({ length: 6 }, (_, n) => (
              <div key={`skel-${n}`} className="skelcard" aria-hidden="true">
                <span className="shimmer skel--art" />
                <span className="shimmer skel--title" />
                <span className="shimmer skel--sub" />
                <span className="shimmer skel--badge" />
                <span className="shimmer skel--line" />
                <span className="shimmer skel--bar" />
                <span className="skel__foot">
                  <span className="shimmer skel--avatar" />
                  <span className="shimmer skel--name" />
                  <span className="shimmer skel--time" />
                </span>
              </div>
            ))}
          <AnimatePresence mode="popLayout">
          {visibleItems.map((item, index) => {
            const total = visibleItems.length;
            const stack = layout === "stack";
            const pos = stack ? (index - (activeIndex % total) + total) % total : 0;
            const depth = Math.min(pos, 3);
            const isTop = stack && pos === 0;
            const hidden = pos > 3;
            return (
              <motion.div
                key={item.id}
                layout="position"
                layoutDependency={`${layout}-${total}`}
                className={stack ? `stackslot${isTop ? " stackslot--top" : ""}` : "slot"}
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{
                  opacity: hidden ? 0 : 1,
                  scale: item.id === selectedId ? 1.03 : 1,
                  top: stack ? depth * 12 : 0,
                  left: stack ? depth * 12 : 0,
                  rotate: stack ? (depth - 1) * 2 : 0,
                }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ type: "spring", stiffness: 300, damping: 26 }}
                style={{
                  zIndex: stack ? total - pos : "auto",
                  visibility: hidden ? "hidden" : "visible",
                }}
                drag={isTop && total > 1 ? "x" : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.7}
                whileDrag={{ scale: 1.02 }}
                onPointerDown={() => {
                  swiped.current = false;
                }}
                onDragStart={() => {
                  swiped.current = true;
                }}
                onDragEnd={(_, info) => {
                  // lamba drag ya tez flick, dono se card badle
                  if (Math.abs(info.offset.x) < 50 && Math.abs(info.velocity.x) < 500) return;
                  const step = info.offset.x < 0 ? 1 : total - 1;
                  setActiveIndex((i) => ((i % total) + step) % total);
                }}
                onClickCapture={(e) => {
                  if (swiped.current) {
                    e.stopPropagation();
                    swiped.current = false;
                  }
                }}
              >
                <ItemCard
                  item={item}
                  tick={tick}
                  selected={item.id === selectedId}
                  onSelect={handleSelect}
                />
              </motion.div>
            );
          })}
          </AnimatePresence>
        </motion.section>

        {layout === "stack" && visibleItems.length > 1 && (
          <div className="stackdots">
            {visibleItems.map((item, index) => (
              <button
                key={item.id}
                type="button"
                aria-label={`Show ${item.name}`}
                className={index === activeIndex % visibleItems.length ? "is-active" : ""}
                onClick={() => setActiveIndex(index)}
              />
            ))}
          </div>
        )}

        <div className="summary">
          <ul>
            {STATUS_ORDER.map((s) => (
              <li key={s}>
                {counts[s]} {STATUS_LABEL[s]}
              </li>
            ))}
          </ul>
          <span className="summary__online">
            {items.length} {text.plural} Online
          </span>
        </div>

        <footer className="copy">{COPYRIGHT}</footer>
      </main>

      <aside className="side" ref={panelRef} aria-label="Login">
        <LoginPanel
          key={`${view}-${selectedId ?? "none"}`}
          view={view}
          selected={selected}
          onChangeSelection={() => setSelectedId(null)}
          onLogin={handleLogin}
        />
      </aside>
      </div>
    </div>
  );
};
