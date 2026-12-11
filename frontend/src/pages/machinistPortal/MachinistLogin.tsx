import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { machinistPortalService } from "../../api/machinistPortalService";
import { normalizeEntityImageUrl } from "../../components/shared/EntityAvatar";
import { queueLoginSuccessToast } from "../../lib/appToast";
import type { CardItem, LoginKind, Status, View } from "./shopFloor/types";
import { COPYRIGHT, STATUS_LABEL, STATUS_ORDER, VIEW_TEXT } from "./shopFloor/data";
import { Header } from "./shopFloor/Header";
import { ItemCard } from "./shopFloor/ItemCard";
import { LoginPanel } from "./shopFloor/LoginPanel";
import { storeTerminalSession } from "./shopFloor/terminalSession";
import "./shopFloor/machinistShopFloor.css";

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
  const [loadError, setLoadError] = useState<string | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);

  const loadFloor = useCallback(async () => {
    try {
      const data = await machinistPortalService.getShopFloor();
      setMachines((data.machines || []).map((item) => mapApiItem(item as ShopFloorApiItem)));
      setProcesses((data.processes || []).map((item) => mapApiItem(item as ShopFloorApiItem)));
      setLoadError(null);
      setTick(0);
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

  const visibleItems = useMemo(() => {
    if (!focusedId) return items;
    const match = items.filter((i) => i.id === focusedId);
    return match.length ? match : items;
  }, [items, focusedId]);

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

        <section className="grid" aria-label={text.nounTitle + "s"}>
          {visibleItems.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              tick={tick}
              selected={item.id === selectedId}
              onSelect={handleSelect}
            />
          ))}
        </section>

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
