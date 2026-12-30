import React, { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Check, Clock, Lock, Send, Tag as TagIcon, UserRound } from "lucide-react";
import toast from "react-hot-toast";
import { workflowService, type ScreenAccess, type TargetAccess } from "../../api/workflowService";
import { useScreenAccess } from "../../hooks/useScreenAccess";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */

export type GateState = "none" | "ok" | "warn" | "turn" | "locked";

export type SetupTarget = { sectionKey: string; fieldKey: string; label: string };
export type SetupRuleView = { names: string[]; strict: boolean; from: "own" | "section" | "page" };

/** Tag setup page: the real cards render normally, but clicking one picks it for tagging. */
export type SetupApi = {
  ruleFor: (sectionKey: string, fieldKey: string) => SetupRuleView | null;
  onPick: (t: SetupTarget) => void;
  selectedKey: string | null;
};

/**
 * Shared cards name quotation sections. A screen that reuses them (sales orders) maps each to its own
 * section; null means the card or field is not tagged on this screen.
 */
export type TargetMapper = (sectionKey: string, fieldKey: string) => [string, string] | null;

type Ctx = {
  mapTarget?: TargetMapper;
  entityType: string;
  entityId: number | null;
  access: ScreenAccess | null;
  refresh: () => Promise<void>;
  setup?: SetupApi;
  hovered?: string | null;
  setHovered?: (k: string | null) => void;
};

const TagGateContext = createContext<Ctx | null>(null);

/** Edits the user already said yes to, for this page visit. */
const acknowledged = new Set<string>();

export function targetAccess(access: ScreenAccess | null, sectionKey: string, fieldKey = ""): TargetAccess | null {
  if (!access) return null;
  return fieldKey ? access.fields[`${sectionKey}.${fieldKey}`] || null : access.sections[sectionKey] || null;
}

export function gateState(target: TargetAccess | null): GateState {
  if (!target || !target.requiredTagNames?.length) return "none";
  if (!target.hasPermission) return target.enforcementMode === "strict" ? "locked" : "warn";
  if (target.task && target.task.assigneeId != null && !target.task.isMine) return "turn";
  return "ok";
}

export function TagGateProvider({
  entityType,
  entityId,
  mapTarget,
  children,
}: {
  entityType: string;
  entityId: number | null;
  mapTarget?: TargetMapper;
  children: React.ReactNode;
}) {
  const { access, refresh } = useScreenAccess(entityType, entityId);
  return (
    <TagGateContext.Provider value={{ entityType, entityId, access, refresh, mapTarget }}>{children}</TagGateContext.Provider>
  );
}

export function TagSetupProvider({
  entityType,
  setup,
  mapTarget,
  children,
}: {
  entityType: string;
  setup: SetupApi;
  mapTarget?: TargetMapper;
  children: React.ReactNode;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  return (
    <TagGateContext.Provider
      value={{ entityType, entityId: null, access: null, refresh: async () => undefined, setup, hovered, setHovered, mapTarget }}
    >
      <div onMouseLeave={() => setHovered(null)}>{children}</div>
    </TagGateContext.Provider>
  );
}

function SetupTargetBox({
  ctx,
  sectionKey,
  fieldKey,
  label,
  className,
  children,
}: {
  ctx: Ctx & { setup: SetupApi };
  sectionKey: string;
  fieldKey: string;
  label: string;
  className: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const key = `${sectionKey}.${fieldKey}`;
  const rule = ctx.setup.ruleFor(sectionKey, fieldKey);
  const hover = ctx.hovered === key;
  const selected = ctx.setup.selectedKey === key;
  const mine = (e: React.SyntheticEvent) => (e.target as HTMLElement).closest?.("[data-setup-target]") === ref.current;

  const swallow = (e: React.SyntheticEvent) => {
    // Nothing on the setup page is really editable.
    if (e.type !== "mouseover") e.preventDefault();
    if (!mine(e)) return;
    e.stopPropagation();
    if (e.type === "focus") (e.target as HTMLElement).blur?.();
    if (e.type === "click") ctx.setup.onPick({ sectionKey, fieldKey, label });
  };

  const field = Boolean(fieldKey);
  const radius = field ? "rounded-xl" : "rounded-[24px]";
  const ownChips = rule?.from === "own";

  return (
    <div
      ref={ref}
      data-setup-target=""
      className={`relative cursor-pointer ${className}`}
      onMouseOver={(e) => {
        if (mine(e) && ctx.hovered !== key) ctx.setHovered?.(key);
      }}
      onPointerDownCapture={swallow}
      onMouseDownCapture={swallow}
      onClickCapture={swallow}
      onFocusCapture={swallow}
      onKeyDownCapture={swallow}
      onDropCapture={swallow}
    >
      <div
        aria-hidden
        className={`pointer-events-none absolute z-[7] transition-all duration-150 ${radius} ${
          field ? "-inset-1" : "-inset-1.5"
        } ${
          selected
            ? "ring-2 ring-[#A00000] bg-[#A00000]/[0.04]"
            : hover
              ? "border-2 border-dashed border-[#A00000]/60 bg-[#A00000]/[0.03]"
              : ownChips
                ? "ring-1 ring-[#A00000]/30"
                : ""
        }`}
      />
      <div
        className={`absolute z-[8] flex items-center gap-1 pointer-events-none ${
          field ? "-top-2.5 right-2" : "-top-3 right-12"
        }`}
      >
        {hover && !selected && (
          <span className="h-5 px-2 rounded-full bg-[#111] text-white text-[10px] font-semibold flex items-center gap-1 shadow">
            <TagIcon className="w-2.5 h-2.5" /> {field ? `Tag field: ${label}` : `Tag ${label}`}
          </span>
        )}
        {rule &&
          (ownChips || hover) &&
          rule.names.map((n) => (
            <span
              key={n}
              className={`h-5 px-2 rounded-full text-[10px] font-semibold flex items-center gap-1 ring-1 shadow-sm ${
                ownChips ? "bg-[#A00000] text-white ring-[#A00000]" : "bg-white text-gray-500 ring-gray-200"
              }`}
            >
              {rule.strict ? <Lock className="w-2.5 h-2.5" /> : <TagIcon className="w-2.5 h-2.5" />}
              {n}
              {!ownChips && <span className="font-normal">· {rule.from === "page" ? "page" : "container"}</span>}
            </span>
          ))}
      </div>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Gate                                                                */
/* ------------------------------------------------------------------ */

/** Anything that changes data: form controls, plus drag handles and draggable items (reordering is an edit too). */
const EDITABLE =
  'input,textarea,select,button,[contenteditable="true"],[role="combobox"],[role="button"],[role="option"],[role="switch"],[role="checkbox"],[role="radio"],[role="slider"],label,[draggable="true"],[data-tag-editable]';
/** Looking is not editing: opening or closing a card or panel, switching tabs, following a link. */
const PASS_THROUGH =
  '[data-tag-gate-ignore],.q-quotation-card__header--collapsible,[aria-label="Close"],[aria-label^="Collapse"],[aria-label^="Expand"],[role="tab"],a[href]';

/**
 * A click on a card header opens or closes the card, but a button sitting inside that header
 * (+ Dispatch Note, + CoC) is still an edit.
 */
function passesThrough(el: HTMLElement): boolean {
  const pass = el.closest?.(PASS_THROUGH) as HTMLElement | null;
  if (!pass) return false;
  const editable = el.closest?.(EDITABLE) as HTMLElement | null;
  return !editable || editable === pass || editable.contains(pass);
}

type GateProps = {
  sectionKey: string;
  /** Only for a field with its own rule; otherwise the container gate covers it. */
  fieldKey?: string;
  label: string;
  children: React.ReactNode;
  className?: string;
  /** Saves for this section do not pass through the quotation (BOM), so record "Edit anyway" now. */
  recordOnAcknowledge?: boolean;
  /** Where the chips sit. */
  chipPlacement?: "card" | "field" | "none";
  /** Kept on the wrapper so in-page section links (?section=, tutorials) still find the card. */
  id?: string;
  "data-tutorial"?: string;
};

export function TagGate({
  sectionKey: rawSectionKey,
  fieldKey: rawFieldKey = "",
  label,
  children,
  className = "",
  recordOnAcknowledge = false,
  chipPlacement,
  id,
  "data-tutorial": dataTutorial,
}: GateProps) {
  const ctx = useContext(TagGateContext);
  const mapped = ctx?.mapTarget ? ctx.mapTarget(rawSectionKey, rawFieldKey) : [rawSectionKey, rawFieldKey];
  const [sectionKey, fieldKey] = mapped ?? [rawSectionKey, rawFieldKey];
  const notHere = mapped === null;
  const wrapRef = useRef<HTMLDivElement>(null);
  const pendingRef = useRef<HTMLElement | null>(null);
  const [asking, setAsking] = useState(false);
  const [highlight, setHighlight] = useState(false);

  const target = targetAccess(ctx?.access ?? null, sectionKey, fieldKey);
  const state = gateState(target);
  const ackKey = `${ctx?.entityType}:${ctx?.entityId || "new"}:${sectionKey}.${fieldKey}`;

  // Deep links from My Work and notifications: ?section=quotation_items
  useEffect(() => {
    if (fieldKey || !ctx) return;
    const want = new URLSearchParams(window.location.search).get("section");
    if (want !== sectionKey || !wrapRef.current) return;
    const el = wrapRef.current;
    const t1 = setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "center" }), 250);
    setHighlight(true);
    const t2 = setTimeout(() => setHighlight(false), 2800);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [ctx?.entityId, sectionKey, fieldKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // With nothing to show, a gate that carries an anchor still renders it.
  const bare = () =>
    id || dataTutorial ? (
      <div id={id} data-tutorial={dataTutorial} className={className}>
        {children}
      </div>
    ) : (
      <>{children}</>
    );

  if (notHere) return bare();

  if (ctx?.setup) {
    return (
      <SetupTargetBox ctx={ctx as Ctx & { setup: SetupApi }} sectionKey={sectionKey} fieldKey={fieldKey} label={label} className={className}>
        {children}
      </SetupTargetBox>
    );
  }

  // Outside the quotation form (shared cards on sales orders), or nothing tagged: no wrapper at all.
  if (!ctx || (state === "none" && !fieldKey && !highlight)) {
    return bare();
  }
  const fromCustomer = fieldKey ? ctx.access?.fromCustomer?.[`${sectionKey}.${fieldKey}`] : undefined;
  const customerBadge = fromCustomer ? <FromCustomerBadge tags={fromCustomer} /> : null;
  if (state === "none" && fieldKey) {
    if (!customerBadge) return <>{children}</>;
    return (
      <div className={`relative ${className}`}>
        <div className="absolute z-[6] -top-2 right-2" data-tag-gate-ignore>
          {customerBadge}
        </div>
        {children}
      </div>
    );
  }

  const needsAsk = (state === "warn" || state === "turn") && !acknowledged.has(ackKey);

  const intercept = (e: React.SyntheticEvent) => {
    // The gate's own prompt and hover card are portals, but React still bubbles their events through here.
    if ((e.target as HTMLElement).closest?.("[data-tag-gate-ui]")) return;
    if (state === "locked") {
      const el = e.target as HTMLElement;
      if (passesThrough(el)) return;
      if (!el.closest?.(EDITABLE)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.type === "focus") el.blur?.();
      toast.error(`${label} is locked to ${target?.requiredTagNames.join(" / ")}.`, { id: `lock-${ackKey}` });
      return;
    }
    if (!needsAsk || asking) {
      if (asking) {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }
    const el = e.target as HTMLElement;
    if (!el?.closest) return;
    if (passesThrough(el)) return;
    // A field inside with its own owner asks its own question.
    const own = el.closest("[data-tag-own]");
    if (own && own !== wrapRef.current) return;
    if (!el.closest(EDITABLE)) return;
    if (e.type === "keydown") {
      const k = (e as React.KeyboardEvent).key;
      if (!(k.length === 1 || k === "Backspace" || k === "Delete" || k === "Enter")) return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "focus") el.blur();
    pendingRef.current = (el.closest(EDITABLE) as HTMLElement) || el;
    setAsking(true);
  };

  const confirm = () => {
    acknowledged.add(ackKey);
    setAsking(false);
    if (recordOnAcknowledge && ctx.entityId) {
      void workflowService.acknowledgeOverride(ctx.entityType, ctx.entityId, sectionKey).catch(() => undefined);
    }
    const el = pendingRef.current;
    setTimeout(() => {
      if (!el) return;
      el.focus?.();
      if (el.matches("button,[role='button'],[role='option'],a[href],label")) el.click();
    }, 0);
  };

  const placement = chipPlacement ?? (fieldKey ? "field" : "card");
  const locked = state === "locked";

  return (
    <div
      ref={wrapRef}
      id={id}
      data-tutorial={dataTutorial}
      data-workflow-section={fieldKey ? undefined : sectionKey}
      data-tag-own={fieldKey || placement === "field" ? "" : undefined}
      className={`relative ${highlight ? "rounded-[24px] ring-2 ring-[#A00000] ring-offset-2 transition-shadow" : ""} ${className}`}
      onPointerDownCapture={intercept}
      onMouseDownCapture={intercept}
      onClickCapture={intercept}
      onFocusCapture={intercept}
      onKeyDownCapture={intercept}
      onPasteCapture={intercept}
      onDragStartCapture={intercept}
      onDropCapture={intercept}
    >
      {(target || customerBadge) && placement !== "none" && (
        <div
          className={`absolute z-[6] flex items-center gap-1 ${
            placement === "card" ? "-top-2.5 right-12" : "-top-2 right-2"
          }`}
          data-tag-gate-ignore
        >
          {customerBadge}
          {target && (
            <TagChips target={target} state={state} label={label} compact={placement === "field"} sectionKey={sectionKey} fieldKey={fieldKey} />
          )}
        </div>
      )}
      <div className={locked ? "opacity-60 [&_input]:cursor-not-allowed" : ""}>{children}</div>

      {asking && target &&
        createPortal(
          <EditAnywayModal
            label={label}
            target={target}
            state={state}
            onCancel={() => {
              setAsking(false);
              pendingRef.current = null;
            }}
            onConfirm={confirm}
          />,
          document.body
        )}
    </div>
  );
}

/** Shorthand for a single field with its own tag. */
export function TagField(props: Omit<GateProps, "chipPlacement"> & { fieldKey: string }) {
  return <TagGate {...props} />;
}

/* ------------------------------------------------------------------ */
/* Chips + hover card                                                  */
/* ------------------------------------------------------------------ */

function TagChips({
  target,
  state,
  label,
  compact,
  sectionKey,
  fieldKey,
}: {
  target: TargetAccess;
  state: GateState;
  label: string;
  compact?: boolean;
  sectionKey: string;
  fieldKey: string;
}) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const show = () => {
    clearTimeout(closeTimer.current);
    setOpen(true);
  };
  const hide = () => {
    closeTimer.current = setTimeout(() => setOpen(false), 140);
  };

  const tone =
    state === "locked"
      ? "bg-[#A00000] text-white ring-[#A00000]"
      : state === "warn"
        ? "bg-amber-50 text-amber-800 ring-amber-200"
        : state === "turn"
          ? "bg-sky-50 text-sky-800 ring-sky-200"
          : "bg-white text-[#A00000] ring-red-200";

  const mine = target.task?.isMine;

  return (
    <>
      <span
        ref={anchor}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        tabIndex={0}
        className={`inline-flex items-center gap-1 rounded-full ring-1 shadow-sm font-semibold cursor-default outline-none ${tone} ${
          compact ? "h-4 px-1.5 text-[9px]" : "h-5 px-2 text-[10px]"
        }`}
      >
        {state === "locked" ? (
          <Lock className={compact ? "w-2 h-2" : "w-2.5 h-2.5"} />
        ) : (
          <TagIcon className={compact ? "w-2 h-2" : "w-2.5 h-2.5"} />
        )}
        <span className="max-w-[140px] truncate">{target.requiredTagNames.join(" · ")}</span>
        {mine && <span className="ml-0.5 w-1.5 h-1.5 rounded-full bg-emerald-500" title="Waiting for you" />}
      </span>
      {open &&
        createPortal(
          <HoverCard
            anchor={anchor.current}
            target={target}
            state={state}
            label={label}
            sectionKey={sectionKey}
            fieldKey={fieldKey}
            onEnter={show}
            onLeave={hide}
          />,
          document.body
        )}
    </>
  );
}

function HoverCard({
  anchor,
  target,
  state,
  label,
  sectionKey,
  fieldKey,
  onEnter,
  onLeave,
}: {
  anchor: HTMLElement | null;
  target: TargetAccess;
  state: GateState;
  label: string;
  sectionKey: string;
  fieldKey: string;
  onEnter: () => void;
  onLeave: () => void;
}) {
  const ctx = useContext(TagGateContext);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(false);

  useLayoutEffect(() => {
    if (!anchor || !ref.current) return;
    const a = anchor.getBoundingClientRect();
    const w = ref.current.offsetWidth;
    const h = ref.current.offsetHeight;
    const left = Math.min(Math.max(8, a.right - w), window.innerWidth - w - 8);
    // Chips sit on a card's top edge: open upward so the card's own buttons stay clickable.
    const above = a.top - h - 6;
    const top = above >= 8 ? above : Math.min(a.bottom + 6, window.innerHeight - h - 8);
    setPos({ top, left });
  }, [anchor]);

  const task = target.task;
  const tags = target.tags || [];

  const markDone = async () => {
    if (!task) return;
    setBusy(true);
    try {
      await workflowService.setQueueTaskStatus(task.id, "completed");
      toast.success(task.toCheck?.length ? `${label} confirmed` : `${label} marked done`);
      await ctx?.refresh();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not update");
    } finally {
      setBusy(false);
    }
  };

  const ask = async () => {
    if (!ctx) return;
    setBusy(true);
    try {
      const res = await workflowService.requestAccess({
        entityType: ctx.entityType,
        entityId: ctx.entityId,
        sectionKey,
        fieldKey,
      });
      setAsked(true);
      toast.success(res.notified ? `Asked ${res.notified === 1 ? "the owner" : `${res.notified} people`} for the change` : "No one to ask in this tag yet");
    } catch {
      toast.error("Could not send the request");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      ref={ref}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
      data-tag-gate-ui=""
      className="fixed z-[10070] w-72 rounded-xl bg-white shadow-2xl ring-1 ring-black/10 overflow-hidden text-left"
    >
      <div className="px-3.5 pt-3 pb-2 border-b border-gray-100">
        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
          {target.inheritedFromPage ? "Page owner" : target.isFieldOverride ? "Field owner" : "Owner"}
        </p>
        <p className="text-xs font-bold text-gray-900 truncate">{label}</p>
        <StatusLine state={state} target={target} />
      </div>

      <div className="max-h-64 overflow-y-auto px-3.5 py-2 space-y-2.5">
        {tags.map((t) => (
          <div key={t.id}>
            <p className="text-[11px] font-bold text-[#A00000] mb-1 inline-flex items-center gap-1">
              <TagIcon className="w-3 h-3" /> {t.name}
            </p>
            {t.members.length === 0 ? (
              <p className="text-[11px] text-gray-400">No one in this tag yet</p>
            ) : (
              <ul className="space-y-1">
                {t.members.map((m, i) => {
                  const holding = task?.assigneeId === m.employeeId && task?.tagId === t.id;
                  return (
                    <li
                      key={m.employeeId}
                      className={`flex items-center gap-2 rounded-lg px-1.5 py-1 ${holding ? "bg-red-50" : ""}`}
                    >
                      <span className="w-4 text-[10px] font-bold text-gray-400">#{i + 1}</span>
                      <EmployeeAvatar name={m.name} avatarUrl={m.avatarUrl} avatarPresetId={m.avatarPresetId} size="xs" />
                      <span className="flex-1 text-[11px] text-gray-800 truncate">{m.name}</span>
                      {holding && <span className="text-[9px] font-bold text-[#A00000] uppercase">Has it</span>}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ))}
      </div>

      {(task?.isMine || state === "locked") && (
        <div className="px-3.5 py-2.5 border-t border-gray-100 bg-gray-50/70 flex justify-end">
          {task?.isMine ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void markDone()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-semibold disabled:opacity-50"
            >
              <Check className="w-3 h-3" /> {task.toCheck?.length ? "Confirm details" : "Mark done"}
            </button>
          ) : (
            <button
              type="button"
              disabled={busy || asked}
              onClick={() => void ask()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#A00000] text-white text-[11px] font-semibold disabled:opacity-50"
            >
              <Send className="w-3 h-3" /> {asked ? "Asked" : "Ask for the change"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function StatusLine({ state, target }: { state: GateState; target: TargetAccess }) {
  const task = target.task;
  const row = (icon: React.ReactNode, text: React.ReactNode, tone: string) => (
    <p className={`mt-1.5 flex items-start gap-1.5 text-[11px] ${tone}`}>
      {icon}
      <span>{text}</span>
    </p>
  );
  const check = task?.toCheck?.length ? (
    <p className="mt-1.5 flex items-start gap-1.5 text-[11px] text-amber-800 bg-amber-50 rounded-md px-2 py-1">
      <UserRound className="w-3 h-3 mt-0.5 shrink-0" />
      <span>
        Filled from the customer: {task.toCheck.join(", ")}.{" "}
        {task.isMine ? "Check and confirm." : task.assigneeName ? `${task.assigneeName} will check it.` : "The tag will check it."}
      </span>
    </p>
  ) : null;
  return (
    <>
      <StatusText state={state} target={target} row={row} />
      {check}
    </>
  );
}

function StatusText({
  state,
  target,
  row,
}: {
  state: GateState;
  target: TargetAccess;
  row: (icon: React.ReactNode, text: React.ReactNode, tone: string) => React.ReactNode;
}) {
  const task = target.task;
  if (state === "locked") return row(<Lock className="w-3 h-3 mt-0.5" />, "Locked. Only these people can change it.", "text-[#A00000]");
  if (state === "warn")
    return row(<AlertTriangle className="w-3 h-3 mt-0.5" />, "You’re not in this tag. If you edit, they will be told.", "text-amber-700");
  if (task?.isMine) return row(<Clock className="w-3 h-3 mt-0.5" />, "Waiting for you.", "text-emerald-700");
  if (task?.assigneeName)
    return row(<UserRound className="w-3 h-3 mt-0.5" />, <>With <b>{task.assigneeName}</b> right now.</>, "text-sky-700");
  return row(<Check className="w-3 h-3 mt-0.5" />, "Nothing waiting here.", "text-gray-500");
}

/** A value picked up from the customer record that its tag has not checked yet. */
function FromCustomerBadge({ tags }: { tags: string[] }) {
  return (
    <span
      title={`Filled from the customer record. ${tags.join(" / ")} will check it.`}
      className="inline-flex items-center h-4 px-1.5 rounded-full bg-amber-50 text-amber-800 ring-1 ring-amber-200 text-[9px] font-semibold shadow-sm cursor-default"
    >
      From customer
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* "Do you really want to edit?"                                        */
/* ------------------------------------------------------------------ */

function EditAnywayModal({
  label,
  target,
  state,
  onCancel,
  onConfirm,
}: {
  label: string;
  target: TargetAccess;
  state: GateState;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const confirmRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const tagLabel = target.requiredTagNames.join(" / ");
  const firstMembers = (target.tags || [])
    .flatMap((t) => t.members)
    .slice(0, 3)
    .map((m) => m.name);

  return (
    <div
      data-tag-gate-ui=""
      className="fixed inset-0 z-[10080] flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4"
      onMouseDown={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-sm rounded-2xl bg-white shadow-2xl p-5 animate-in fade-in zoom-in-95 duration-150"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center mb-3">
          <AlertTriangle className="w-5 h-5 text-amber-600" />
        </div>
        <h3 className="text-sm font-bold text-gray-900">Do you really want to edit?</h3>
        {state === "turn" ? (
          <p className="text-xs text-gray-600 mt-1.5 leading-relaxed">
            <b>{label}</b> is assigned to <b>{target.task?.assigneeName || "someone else"}</b> in the{" "}
            <b>{tagLabel}</b> queue. You can still edit it, and they will be told that you did.
          </p>
        ) : (
          <p className="text-xs text-gray-600 mt-1.5 leading-relaxed">
            <b>{label}</b> belongs to the <b>{tagLabel}</b> tag, and you’re not in it. You can still edit it.{" "}
            {firstMembers.length ? (
              <>
                {firstMembers.join(", ")}
                {(target.tags || []).flatMap((t) => t.members).length > firstMembers.length ? " and others" : ""} will be
                told who made the change.
              </>
            ) : (
              "The tag will be told who made the change."
            )}
          </p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={onConfirm}
            className="px-3 py-1.5 rounded-lg bg-[#A00000] text-white text-xs font-semibold hover:bg-[#800000]"
          >
            Edit anyway
          </button>
        </div>
      </div>
    </div>
  );
}
