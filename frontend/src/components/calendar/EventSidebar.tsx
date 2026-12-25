import React, { useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { CalendarDays, CheckCircle2, ChevronDown, ExternalLink, MapPin, Package, User, Video, X, XCircle } from "lucide-react";
import { Badge, type BadgeProps } from "../ui/Badge";
import { Button, type ButtonProps } from "../ui/Button";
import type { CalendarEvent } from "../../types/calendar.types";
import { layerColor } from "../../lib/calendarTheme";
import { eventOccursOnDay, formatTimeRange } from "../../lib/calendarUtils";
import "./eventSidebar.css";

interface Props {
  event: CalendarEvent | null;
  day: Date;
  events: CalendarEvent[];
  readOnly?: boolean;
  openSignal: number;
  onSelect: (ev: CalendarEvent | null) => void;
  onEdit: (ev: CalendarEvent) => void;
  onComplete: (ev: CalendarEvent) => void;
  onDelete: (id: string) => void;
  overview: React.ReactNode;
}

const LINKED: Record<string, string> = { purchase_order: "Purchase Order", sales_order: "Sales Order", quotation: "Quotation", job: "Production Job" };
const TONES: Record<string, BadgeProps["variant"]> = {
  completed: "success", finished: "success", approved: "success", low: "success",
  pending: "warning", medium: "warning",
  overdue: "error", expired: "error", high: "error", urgent: "error",
  scheduled: "info", in_progress: "info", issued: "info",
};

const words = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const longDate = (d: Date) => d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

function categoryOf(ev: CalendarEvent) {
  if (ev.type !== "reminder") {
    if (ev.linkedPO) return LINKED.purchase_order;
    if (ev.linkedEntityType) return LINKED[ev.linkedEntityType];
  }
  return words(ev.type);
}

type Row = { icon: typeof User; label: string; value?: React.ReactNode };

// Only fields that the record really has become rows and sections.
function sectionsOf(ev: CalendarEvent): { title: string; rows: Row[]; note?: string }[] {
  const linked = Boolean(ev.linkedEntityType || ev.linkedPO);
  const video = ev.videoLink || ev.raw?.videoLink;
  return [
    {
      title: "Schedule",
      rows: [
        { icon: CalendarDays, label: longDate(new Date(ev.startAt)), value: formatTimeRange(ev) },
        { icon: MapPin, label: "Location", value: ev.location || ev.raw?.location },
        { icon: Video, label: "Meeting", value: video && <a href={video} target="_blank" rel="noopener noreferrer" className="text-primary underline">Join video meeting</a> },
        { icon: Package, label: "Quantity expected", value: ev.quantity != null && `${ev.quantity} units` },
      ],
    },
    {
      title: "People",
      rows: [
        { icon: User, label: linked ? "Customer" : ev.type === "absence" ? "Employee" : "Assignee", value: linked ? ev.customerName : ev.assignedUser?.fullName || "Unassigned" },
        { icon: CheckCircle2, label: "Approved by", value: ev.type === "absence" && ev.approvedByName },
      ],
    },
    { title: "Notes", rows: [], note: ev.description },
  ]
    .map((s) => ({ ...s, rows: s.rows.filter((r) => r.value) }))
    .filter((s) => s.rows.length || s.note);
}

type Action = { label: string; icon?: typeof User; variant: ButtonProps["variant"]; run: () => void };

function actionsOf(ev: CalendarEvent, p: Props): Action[] {
  if (p.readOnly) return [];
  if (ev.linkedEntityType || ev.linkedPO) return [{ label: "Open order details", icon: ExternalLink, variant: "primary", run: () => p.onEdit(ev) }];
  const leave = ev.type === "absence" || Boolean(ev.machinistAbsenceId);
  const list: (Action | false)[] = [
    !ev.isCompleted && { label: "Edit details", variant: "primary", run: () => p.onEdit(ev) },
    leave && { label: "Cancel leave", icon: XCircle, variant: "danger", run: () => p.onDelete(ev.id) },
    !leave && !ev.isCompleted && { label: "Complete", icon: CheckCircle2, variant: "secondary", run: () => p.onComplete(ev) },
  ];
  return list.filter(Boolean) as Action[];
}

function Section({ title, start = true, children }: { title: string; start?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(start);
  return (
    <section className="evs-card">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="evs-toggle">
        {title}
        <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="evs-content">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

export function EventSidebar(props: Props) {
  const { event, day, events, openSignal, onSelect, overview } = props;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (openSignal) setOpen(true);
  }, [openSignal]);
  const dayEvents = events.filter((e) => eventOccursOnDay(e, day));
  const status = event && event.type !== "reminder" ? event.statusOverride || event.status : null;
  const tags = event ? [status, event.type !== "reminder" ? event.priority : null].filter(Boolean) as string[] : [];

  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}>
      <motion.aside aria-label="Event details" initial={{ x: 24, opacity: 0 }} animate={{ x: 0, opacity: 1 }} className={`evs ${open ? "is-open" : ""}`}>
        <button type="button" className="evs-toggle evs-handle" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className="truncate">{event ? event.title : "Details"}</span>
          <ChevronDown className={`w-4 h-4 shrink-0 ${open ? "" : "rotate-180"}`} />
        </button>

        <div className="evs-body">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={event ? event.id : day.toDateString()} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} className="evs-stack">
              {event ? (
                <>
                  <header className="evs-card evs-content">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge>
                        <i className="evs-dot mr-1.5" style={{ background: layerColor(event.type, Boolean(event.linkedPO)).main }} />
                        {categoryOf(event)}
                      </Badge>
                      {tags.map((t) => <Badge key={t} variant={TONES[t.toLowerCase()] ?? "default"}>{words(t)}</Badge>)}
                      <Button variant="ghost" size="sm" aria-label="Close details" onClick={() => onSelect(null)} className="ml-auto !p-1"><X className="w-4 h-4" /></Button>
                    </div>
                    <h3 className="evs-title mt-2">{event.title}</h3>
                  </header>

                  {sectionsOf(event).map((s) => (
                    <Section key={s.title} title={s.title}>
                      {s.rows.map(({ icon: Icon, label, value }) => (
                        <div key={label} className="evs-row">
                          <Icon className="w-4 h-4 mt-0.5 shrink-0 text-primary" />
                          <dl className="min-w-0"><dt>{label}</dt><dd>{value}</dd></dl>
                        </div>
                      ))}
                      {s.note && <p className="whitespace-pre-line break-words">{s.note}</p>}
                    </Section>
                  ))}

                  <div className="flex flex-wrap gap-2">
                    {actionsOf(event, props).map(({ label, icon: Icon, variant, run }) => (
                      <Button key={label} variant={variant} onClick={run} icon={Icon && <Icon className="w-4 h-4" />} className="flex-1 h-10">{label}</Button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="evs-card evs-content">
                  <h3 className="evs-title">{longDate(day)}</h3>
                  <p className="mt-1 mb-2 text-gray-600">{dayEvents.length ? `${dayEvents.length} items. Hover or click one.` : "Nothing scheduled for this day."}</p>
                  {dayEvents.map((ev) => (
                    <Button key={ev.id} variant="ghost" size="sm" onClick={() => onSelect(ev)} className="w-full !justify-start gap-2">
                      <i className="evs-dot" style={{ background: layerColor(ev.type, Boolean(ev.linkedPO)).main }} />
                      <span className="truncate">{ev.title}</span>
                    </Button>
                  ))}
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          <Section title="Overview" start={false}>
            <div className="evs-overview">{overview}</div>
          </Section>
        </div>
      </motion.aside>
    </MotionConfig>
  );
}