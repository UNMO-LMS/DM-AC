# change7.ps1 - Connected progress flow with animated beams (run change1-6 first)
# Run from the project root (Code2):  powershell -ExecutionPolicy Bypass -File .\change7.ps1
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

$design = "frontend/src/components/quotations/design"
$ui = "frontend/src/components/ui"
$form = "frontend/src/pages/quotations/QuotationForm.tsx"

if (-not (Test-Path (Join-Path $root "$design/FocusBeam.tsx"))) { throw "Pehle change1 se change6 tak chalao (Code2 folder se)." }

function Swap([string]$content, [string]$pattern, [string]$replacement, [string]$file) {
    $rx = New-Object System.Text.RegularExpressions.Regex($pattern)
    if (-not $rx.IsMatch($content)) { throw "Anchor nahi mila: $file -> $pattern (koi file change nahi hui)" }
    return $rx.Replace($content, $replacement, 1)
}

$updated = $null
$c = [IO.File]::ReadAllText((Join-Path $root $form), $utf8)
if ($c.Contains("QuotationFlow")) {
    Write-Host "Skip (pehle se applied): QuotationForm.tsx"
} else {
    $nl = "`n"; if ($c.Contains("`r`n")) { $nl = "`r`n" }
    $c = Swap $c '(import \{ QuotationFormSkeleton \} from [^\r\n]+;)' "`$1${nl}import { QuotationFlow } from `"../../components/quotations/design/QuotationFlow`";" $form
    $flowTag = @(
        '{activeTab === "details" ? (',
        '            <QuotationFlow',
        '              missingKeys={getAllUnfilledFields().map((f) => f.key)}',
        '              itemCount={items.length}',
        '            />',
        '          ) : null}',
        '',
        '          '
    ) -join $nl
    $c = Swap $c '(?=\{activeTab === "email" && isEdit && id \? \()' $flowTag $form
    if (-not $c.Contains("const getAllUnfilledFields")) { throw "getAllUnfilledFields nahi mila (koi file change nahi hui)" }
    $updated = $c
}

$newFiles = [ordered]@{}

$newFiles["$ui/honest-animated-beam.tsx"] = @'
import { useEffect, useState, type CSSProperties, type RefObject } from "react";

import { cn } from "@/lib/utils";

export interface AnimatedBeamProps {
  /** The positioned element both nodes sit inside. The beam is drawn over it. */
  containerRef: RefObject<HTMLElement | null>;
  /** Element the beam starts from. */
  fromRef: RefObject<HTMLElement | null>;
  /** Element the beam ends at. */
  toRef: RefObject<HTMLElement | null>;
  /** Lifts the middle of the path by this many px. Negative values push it down. */
  curvature?: number;
  /** Run the pulse from `toRef` back to `fromRef`. */
  reverse?: boolean;
  /** Seconds for the pulse to travel the path. */
  duration?: number;
  /** Seconds before the first pulse. Use different delays to stagger beams. */
  delay?: number;
  /** Length of the pulse, including its fading tail, as a fraction of the path from 0 to 1. */
  pulseLength?: number;
  /** Color of the resting path. */
  pathColor?: string;
  /** Stroke width of the path and pulse, in px. */
  pathWidth?: number;
  /** Opacity of the resting path. */
  pathOpacity?: number;
  /** Color of the pulse's head. */
  gradientStartColor?: string;
  /** Color the tail fades to. */
  gradientStopColor?: string;
  startXOffset?: number;
  startYOffset?: number;
  endXOffset?: number;
  endYOffset?: number;
  className?: string;
}

type Geometry = {
  width: number;
  height: number;
  d: string;
};

/** Number of stacked strokes that build the pulse's fading tail. */
const PULSE_LAYERS = 6;

/**
 * Draws a curved line between two elements and sends a light pulse along it.
 * Both nodes and the beam share a `relative` container; the path is measured
 * from their boxes and recomputed whenever the container or a node resizes.
 *
 * The path is a cubic curve that leaves and arrives horizontally, so several
 * beams into one node fan out cleanly. The pulse is a comet: a bright head
 * with a tail that fades out behind it.
 */
export function AnimatedBeam({
  containerRef,
  fromRef,
  toRef,
  curvature = 0,
  reverse = false,
  duration = 4,
  delay = 0,
  pulseLength = 0.25,
  pathColor = "var(--muted-foreground)",
  pathWidth = 1.5,
  pathOpacity = 0.2,
  gradientStartColor = "var(--foreground)",
  gradientStopColor = "color-mix(in oklch, var(--foreground) 15%, transparent)",
  startXOffset = 0,
  startYOffset = 0,
  endXOffset = 0,
  endYOffset = 0,
  className,
}: AnimatedBeamProps) {
  const [geometry, setGeometry] = useState<Geometry | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const from = fromRef.current;
    const to = toRef.current;
    if (!container || !from || !to) return;

    const measure = () => {
      const box = container.getBoundingClientRect();
      const a = from.getBoundingClientRect();
      const b = to.getBoundingClientRect();
      const x1 = a.left - box.left + a.width / 2 + startXOffset;
      const y1 = a.top - box.top + a.height / 2 + startYOffset;
      const x2 = b.left - box.left + b.width / 2 + endXOffset;
      const y2 = b.top - box.top + b.height / 2 + endYOffset;
      // Control points sit halfway along the x axis at each end's height, so
      // the curve leaves and arrives level. `curvature` lifts both of them.
      const reach = (x2 - x1) / 2;
      setGeometry({
        width: box.width,
        height: box.height,
        d: `M ${x1},${y1} C ${x1 + reach},${y1 - curvature} ${x2 - reach},${y2 - curvature} ${x2},${y2}`,
      });
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(from);
    observer.observe(to);
    return () => observer.disconnect();
  }, [containerRef, fromRef, toRef, curvature, startXOffset, startYOffset, endXOffset, endYOffset]);

  if (!geometry) return null;

  const tail = Math.min(Math.max(pulseLength, 0.02), 1);
  // Paths are normalised to a length of 1. Each layer is a single dash whose
  // head sits at the same point, so the overlapping layers are brightest at
  // the head and fade toward the end of the tail. The head travels from the
  // start of the path to past its end, carrying the whole tail off the path.
  const layers = Array.from({ length: PULSE_LAYERS }, (_, index) => {
    const share = (PULSE_LAYERS - index) / PULSE_LAYERS;
    const length = tail * share;
    const headStart = reverse ? 1 : 0;
    const headEnd = reverse ? -tail : 1 + tail;
    // A dash of `length` starting at -offset ends at its head, so
    // offset = length - head going forward. Going backward the head leads,
    // so offset = -head.
    const offset = (head: number) => (reverse ? -head : length - head);
    return {
      length,
      from: offset(headStart),
      to: offset(headEnd),
      color: `color-mix(in oklch, ${gradientStartColor} ${Math.round((1 - share) * 100)}%, ${gradientStopColor})`,
    };
  });

  return (
    <>
      <style>
        {`@keyframes beui-animated-beam{from{stroke-dashoffset:var(--beam-from)}to{stroke-dashoffset:var(--beam-to)}}.beui-animated-beam{animation:beui-animated-beam var(--beam-duration) linear infinite;animation-delay:var(--beam-delay);animation-fill-mode:backwards}@media(prefers-reduced-motion:reduce){.beui-animated-beam{display:none}}`}
      </style>
      <svg
        aria-hidden
        fill="none"
        width={geometry.width}
        height={geometry.height}
        viewBox={`0 0 ${geometry.width} ${geometry.height}`}
        className={cn("pointer-events-none absolute top-0 left-0 overflow-visible", className)}
      >
        <path
          d={geometry.d}
          stroke={pathColor}
          strokeWidth={pathWidth}
          strokeOpacity={pathOpacity}
          strokeLinecap="round"
        />
        {layers.map((layer, index) => (
          <path
            key={index}
            d={geometry.d}
            pathLength={1}
            className="beui-animated-beam"
            stroke={layer.color}
            strokeOpacity={0.45}
            strokeWidth={pathWidth}
            strokeLinecap="round"
            strokeDasharray={`${layer.length} ${3 + tail}`}
            strokeDashoffset={layer.from}
            style={
              {
                "--beam-from": layer.from,
                "--beam-to": layer.to,
                "--beam-duration": `${duration}s`,
                "--beam-delay": `${delay}s`,
              } as CSSProperties
            }
          />
        ))}
      </svg>
    </>
  );
}

export default AnimatedBeam;
'@

$newFiles["$design/QuotationFlow.tsx"] = @'
import React, { createRef, useContext, useMemo, useRef } from "react";
import { CalendarClock, Calculator, Check, CreditCard, FileText, MessageSquare, Paperclip } from "lucide-react";
import { AnimatedBeam } from "@/components/ui/honest-animated-beam";
import { cn } from "@/lib/utils";
import { QuotationDesignContext } from "./designContext";

type Props = {
  /** Keys of unfilled fields, from the same check the Create button uses. */
  missingKeys: string[];
  itemCount: number;
};

// Order follows the form's own unlock rule: information and timeline first, then items.
const STEPS = [
  { id: "details", label: "Details", Icon: FileText, color: "#A00000", target: "#q-missing-anchor-details",
    keys: ["customer", "customerEmail", "customerPhone", "customerTier", "selectedPoc"] },
  { id: "billing", label: "Billing", Icon: CreditCard, color: "#EA580C", target: "#q-missing-anchor-billing",
    keys: ["paymentTerms", "billingAddress", "customerPo", "shippingMethod"] },
  { id: "timeline", label: "Timeline", Icon: CalendarClock, color: "#CA8A04", target: "#q-missing-anchor-timeline",
    keys: ["quotedDate", "expirationDate", "lowPriorityDate", "moderatePriorityDate", "highPriorityDate"] },
  { id: "items", label: "Items", Icon: Calculator, color: "#16A34A", target: "#quotation-form [data-q-keep-item-selection]",
    keys: ["subconVendor"] },
  { id: "documents", label: "Files", Icon: Paperclip, color: "#0284C7", target: "#q-missing-anchor-documents",
    keys: ["documents"] },
  { id: "notes", label: "Notes", Icon: MessageSquare, color: "#7C3AED", target: "#q-missing-anchor-notes",
    keys: ["notes"] },
];

function goTo(selector: string) {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return;
  el.querySelector<HTMLElement>('.q-quotation-card__header[aria-expanded="false"]')?.click();
  el.scrollIntoView({ behavior: "smooth", block: "start" });
}

export const QuotationFlow: React.FC<Props> = ({ missingKeys, itemCount }) => {
  const enabled = useContext(QuotationDesignContext);
  const containerRef = useRef<HTMLDivElement>(null);
  const nodes = useMemo(() => STEPS.map(() => createRef<HTMLButtonElement>()), []);
  if (!enabled) return null;

  const done = STEPS.map(
    (step) => !step.keys.some((k) => missingKeys.includes(k)) && (step.id !== "items" || itemCount > 0),
  );
  const current = done.indexOf(false);
  const count = done.filter(Boolean).length;

  return (
    <nav aria-label="Quotation progress" className="mb-5 rounded-xl border border-slate-200 bg-white px-3 py-3 shadow-sm sm:px-6">
      <div ref={containerRef} className="relative flex items-start justify-between">
        {STEPS.slice(1).map((step, i) => (
          <AnimatedBeam
            key={step.id}
            containerRef={containerRef}
            fromRef={nodes[i]}
            toRef={nodes[i + 1]}
            duration={3}
            pulseLength={0.45}
            pathWidth={done[i] ? 3 : 2}
            pathColor={done[i] ? STEPS[i].color : "#CBD5E1"}
            pathOpacity={done[i] ? 0.45 : 0.7}
            gradientStartColor={done[i] ? STEPS[i].color : "transparent"}
            gradientStopColor="transparent"
          />
        ))}

        {STEPS.map(({ id, label, Icon, color, target }, i) => (
          <div key={id} className="z-10 flex w-11 flex-col items-center gap-1">
            <button
              ref={nodes[i]}
              type="button"
              onClick={() => goTo(target)}
              aria-label={`${label}: ${done[i] ? "complete" : "incomplete"}`}
              aria-current={i === current ? "step" : undefined}
              className={cn(
                "relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-2 bg-white text-slate-400 transition-colors duration-500",
                !done[i] && "border-slate-200",
                i === current && "border-[#A00000] text-[#A00000] ring-4 ring-[#A00000]/10",
              )}
              style={done[i] ? { background: color, borderColor: color, color: "#fff" } : undefined}
            >
              <Icon size={18} aria-hidden />
              {done[i] ? (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-emerald-600 text-white">
                  <Check size={10} strokeWidth={3} aria-hidden />
                </span>
              ) : null}
            </button>
            <span
              className={cn("hidden whitespace-nowrap text-[11px] font-semibold sm:block", !done[i] && "text-slate-400", i === current && "text-[#A00000]")}
              style={done[i] ? { color } : undefined}
            >
              {label}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-center text-[11px] text-slate-500">
        {count} / {STEPS.length} complete
        {current >= 0 ? ` - Next: ${STEPS[current].label}` : " - All sections ready"}
      </p>
    </nav>
  );
};
'@

$backup = Join-Path $root ("_backup/change7-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
if ($updated) {
    $dst = Join-Path $backup $form
    New-Item -ItemType Directory -Force -Path (Split-Path $dst) | Out-Null
    Copy-Item (Join-Path $root $form) $dst
    [IO.File]::WriteAllText((Join-Path $root $form), $updated, $utf8)
    Write-Host "Updated: $form" -ForegroundColor Green
}
foreach ($rel in $newFiles.Keys) {
    [IO.File]::WriteAllText((Join-Path $root $rel), $newFiles[$rel] + "`n", $utf8)
    Write-Host "Written: $rel" -ForegroundColor Green
}
Write-Host ""
Write-Host "change7 complete. Browser refresh karo." -ForegroundColor Cyan
if ($updated) { Write-Host "Backup: $backup" }