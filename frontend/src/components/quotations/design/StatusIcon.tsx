import { useContext, useEffect, useRef, useState } from "react";
import {
  Circle,
  CircleX,
  LoaderCircle,
  Package,
  Send,
  SignalHigh,
  SignalLow,
  SignalMedium,
  Siren,
  type LucideIcon,
} from "lucide-react";
import { ContentWritingIcon } from "./ContentWritingIcon";
import { ReadyCheckIcon } from "./ReadyCheckIcon";
import { PartialMoonIcon } from "./PartialMoonIcon";
import { RejectedBanIcon, WonPartyIcon } from "./StatusMotionIcons3";
import { CompletedListIcon, ApprovedStampIcon } from "./StatusMotionIcons2";
import { PendingClockIcon, SentSendIcon } from "./StatusMotionIcons";
import { AnimatedSelectOpenContext } from "./selectOpenContext";

/** Status / priority -> base colour. Used for the full-width row / value bar tint and the icon colour. */
export const STATUS_TONE: Record<string, string> = {
  draft: "#F59E0B",
  ready: "#0EA5E9",
  active: "#16A34A",
  pending: "#F97316",
  inactive: "#DC2626",
  sent: "#3B82F6",
  issued: "#3B82F6",
  ordered: "#6366F1",
  "in progress": "#0EA5E9",
  approved: "#16A34A",
  won: "#16A34A",
  "partially won": "#F19B13",
  completed: "#15803D",
  rejected: "#DC2626",
  lost: "#DC2626",
  cancelled: "#DC2626",
  // priority levels (same dropdown look)
  low: "#16A34A",
  medium: "#EAB308",
  high: "#EA580C",
  urgent: "#DC2626",
};

export const DEFAULT_STATUS_TONE = "#64748B";

const ICON: Record<string, LucideIcon | typeof ContentWritingIcon> = {
  draft: ContentWritingIcon,
  ready: ReadyCheckIcon,
  active: ReadyCheckIcon,
  pending: PendingClockIcon,
  inactive: RejectedBanIcon,
  sent: SentSendIcon,
  issued: Send,
  ordered: Package,
  "in progress": LoaderCircle,
  approved: ApprovedStampIcon,
  won: WonPartyIcon,
  "partially won": PartialMoonIcon,
  completed: CompletedListIcon,
  rejected: RejectedBanIcon,
  lost: CircleX,
  cancelled: CircleX,
  low: SignalLow,
  medium: SignalMedium,
  high: SignalHigh,
  urgent: Siren,
};

/**
 * Same feel as the Details card icon (CardIcon): the icon pops in with a spring and its
 * strokes draw themselves once, then it replays on hover. In the dropdown list the draw also
 * replays every time the list opens, one row after another. Animation itself is pure CSS
 * (animated-select.css), so prefers-reduced-motion switches it off.
 */
export function StatusIcon({ status }: { status: string }) {
  const open = useContext(AnimatedSelectOpenContext);
  const ref = useRef<HTMLSpanElement>(null);
  const wasOpen = useRef(false);
  const [anim, setAnim] = useState({ n: 0, delayed: true });

  // hover on the whole row / value bar replays the icon (no stagger delay)
  useEffect(() => {
    const host = ref.current?.closest(".q-as-item, .q-as-trigger, [data-st-host]");
    if (!host) return undefined;
    const replay = () => setAnim((a) => ({ n: a.n + 1, delayed: false }));
    host.addEventListener("mouseenter", replay);
    return () => host.removeEventListener("mouseenter", replay);
  }, []);

  // list rows redraw each time the dropdown opens (staggered via --q-i)
  useEffect(() => {
    const inRow = Boolean(ref.current?.closest(".q-as-item"));
    if (inRow && open && !wasOpen.current) setAnim((a) => ({ n: a.n + 1, delayed: true }));
    wasOpen.current = open;
  }, [open]);

  const Icon = ICON[status.trim().toLowerCase()] ?? Circle;

  return (
    <span
      ref={ref}
      key={`${status}-${anim.n}`}
      aria-hidden="true"
      className={anim.delayed ? "q-st__icon" : "q-st__icon is-replay"}
    >
      <Icon size={20} strokeWidth={2} />
    </span>
  );
}
