# change1.ps1
# Fade-in text animation (motion) - Quotation form
#
# Step 1/4  frontend/src/components/ui/fade-through.tsx   : FadeThrough component (as given)
# Step 2/4  frontend/src/components/ui/fade-in-text.tsx   : FadeInText (same enter animation, plays on mount)
# Step 3/4  QuotationCollapsibleCardHeader.tsx            : card titles fade in on page reload / open
# Step 4/4  quotations/design/fields.css                  : dropdown options fade in each time dropdown opens
#
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change1.ps1
# No backup is created.
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

$ui     = Join-Path $root "frontend/src/components/ui"
$header = Join-Path $root "frontend/src/components/quotations/QuotationCollapsibleCardHeader.tsx"
$css    = Join-Path $root "frontend/src/components/quotations/design/fields.css"

if (-not (Test-Path $ui) -or -not (Test-Path $header) -or -not (Test-Path $css)) {
  throw "Code2 folder se chalao (frontend/src/components/ui ya quotations files nahi mili)."
}

function ReadText($path) { return ([IO.File]::ReadAllText($path)).Replace("`r`n", "`n") }
function Save($path, $text) { [IO.File]::WriteAllText($path, $text.Replace("`r`n", "`n"), $utf8) }

# ---------------------------------------------------------------- Step 1
Write-Host "Step 1/4: ui/fade-through.tsx" -ForegroundColor Cyan
$ft = Join-Path $ui "fade-through.tsx"
if (Test-Path $ft) {
  Write-Host "   (already exists - skip)" -ForegroundColor DarkGray
} else {
  $code = @'
"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";

export interface FadeThroughProps {
  className?: string;
  /** Interval between phrase transitions, in milliseconds. */
  interval?: number;
  phrases: string[];
}

const ENTER_DURATION_S = 0.42;
const EXIT_DURATION_S = 0.26;
const ENTER_EASE = [0.2, 0, 0, 1] as const;
const EXIT_EASE = [0.4, 0, 1, 1] as const;

/**
 * FadeThrough - Material-style phrase cycling: old text fades out,
 * new text fades in with a soft delay. From the animate-text catalog
 * (`fade-through`). Best for hero copy swaps and rotating taglines.
 */
export default function FadeThrough({
  phrases,
  className = "",
  interval = 2500,
}: FadeThroughProps) {
  const shouldReduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (shouldReduceMotion || phrases.length <= 1) {
      return;
    }
    const id = setInterval(() => {
      setIndex((prev) => (prev + 1) % phrases.length);
    }, interval);
    return () => clearInterval(id);
  }, [shouldReduceMotion, phrases.length, interval]);

  const current = phrases[index] ?? "";

  return (
    <span
      aria-live="polite"
      className={className}
      style={{ display: "inline-block", position: "relative" }}
    >
      <AnimatePresence mode="wait">
        <motion.span
          animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
          exit={{
            opacity: 0,
            y: -4,
            scale: 1,
            filter: "blur(0px)",
            transition: { duration: EXIT_DURATION_S, ease: EXIT_EASE },
          }}
          initial={
            shouldReduceMotion
              ? { opacity: 1 }
              : { opacity: 0, y: 6, scale: 0.99, filter: "blur(2px)" }
          }
          key={index}
          style={{ display: "inline-block" }}
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : { duration: ENTER_DURATION_S, ease: ENTER_EASE }
          }
        >
          {current}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
'@
  Save $ft ($code + "`n")
  Write-Host "   OK" -ForegroundColor Green
}

# ---------------------------------------------------------------- Step 2
Write-Host "Step 2/4: ui/fade-in-text.tsx" -ForegroundColor Cyan
$fi = Join-Path $ui "fade-in-text.tsx"
if (Test-Path $fi) {
  Write-Host "   (already exists - skip)" -ForegroundColor DarkGray
} else {
  $code = @'
"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

export interface FadeInTextProps {
  children: ReactNode;
  className?: string;
  /** Delay before the fade starts, in seconds. */
  delay?: number;
}

const ENTER_DURATION_S = 0.42;
const ENTER_EASE = [0.2, 0, 0, 1] as const;

/**
 * FadeInText - same enter animation as FadeThrough (fade + soft rise + blur),
 * but plays once whenever it mounts (page reload, route open). Respects
 * prefers-reduced-motion.
 */
export default function FadeInText({ children, className = "", delay = 0 }: FadeInTextProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      className={className}
      initial={
        shouldReduceMotion
          ? { opacity: 1 }
          : { opacity: 0, y: 6, filter: "blur(2px)" }
      }
      transition={
        shouldReduceMotion
          ? { duration: 0 }
          : { duration: ENTER_DURATION_S, ease: ENTER_EASE, delay }
      }
    >
      {children}
    </motion.div>
  );
}
'@
  Save $fi ($code + "`n")
  Write-Host "   OK" -ForegroundColor Green
}

# ---------------------------------------------------------------- Step 3
Write-Host "Step 3/4: QuotationCollapsibleCardHeader.tsx (title fade on reload)" -ForegroundColor Cyan
$t = ReadText $header
if ($t.Contains("FadeInText")) {
  Write-Host "   (already applied - skip)" -ForegroundColor DarkGray
} else {
  $impA = 'import { ChevronUp } from "lucide-react";'
  $impB = "import { ChevronUp } from `"lucide-react`";`nimport FadeInText from `"@/components/ui/fade-in-text`";"
  $oldA = '<div className="q-quotation-card__header-main min-w-0 flex-1">{children}</div>'
  $newA = '<FadeInText className="q-quotation-card__header-main min-w-0 flex-1">{children}</FadeInText>'
  if (-not $t.Contains($impA) -or -not $t.Contains($oldA)) {
    throw "QuotationCollapsibleCardHeader.tsx ka structure alag hai - manual check karo."
  }
  $t = $t.Replace($impA, $impB).Replace($oldA, $newA)
  Save $header $t
  Write-Host "   OK" -ForegroundColor Green
}

# ---------------------------------------------------------------- Step 4
Write-Host "Step 4/4: design/fields.css (dropdown options fade)" -ForegroundColor Cyan
$t = ReadText $css
if ($t.Contains("q-fade-through-in")) {
  Write-Host "   (already applied - skip)" -ForegroundColor DarkGray
} else {
  $block = @'

/* q-fade-through-in: dropdown khulte hi options ka text fade-in (Ant select + anchored menu) */
@keyframes q-fade-through-in {
  from { opacity: 0; transform: translateY(6px); filter: blur(2px); }
  to   { opacity: 1; transform: translateY(0);   filter: blur(0); }
}

.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option-content,
.q-anchored-menu__option-label {
  animation: q-fade-through-in 0.42s cubic-bezier(0.2, 0, 0, 1) both;
}

.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(2) .ant-select-item-option-content { animation-delay: 0.03s; }
.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(3) .ant-select-item-option-content { animation-delay: 0.06s; }
.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(4) .ant-select-item-option-content { animation-delay: 0.09s; }
.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(5) .ant-select-item-option-content { animation-delay: 0.12s; }
.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(n+6) .ant-select-item-option-content { animation-delay: 0.15s; }

@media (prefers-reduced-motion: reduce) {
  .ant-select-dropdown .ant-select-item-option-content,
  .q-anchored-menu__option-label {
    animation: none;
  }
}
'@
  $t = $t.TrimEnd("`n") + "`n" + $block + "`n"
  Save $css $t
  Write-Host "   OK" -ForegroundColor Green
}

# motion dependency check (already in frontend/package.json)
$pkg = ReadText (Join-Path $root "frontend/package.json")
if (-not $pkg.Contains('"motion"')) {
  Write-Host "WARNING: 'motion' package.json me nahi mila. Chalao: npm install motion --workspace=frontend" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Done. Browser refresh karo: /app/quotations/add" -ForegroundColor Green
Write-Host " - Reload par card titles (Details, Billing Info ...) fade-in honge." -ForegroundColor Gray
Write-Host " - Status/Priority wagera dropdown kholne par options ka text fade-in hoga." -ForegroundColor Gray
Write-Host "Speed badalni ho to fade-in-text.tsx me ENTER_DURATION_S ya fields.css me 0.# change2.ps1
# Smoother fade + proper reload skeleton (Quotation form)
#
# Step 1/5  ui/fade-in-text.tsx                  : slower, softer ease (0.7s) + optional delay
# Step 2/5  design/QuotationFormSkeleton.tsx     : skeleton ab real form jaisa (title+button, stepper, tinted cards)
# Step 3/5  design/QuotationRevealWrap.tsx       : skeleton -> form crossfade (blank flash nahi)
# Step 4/5  design/fields.css                    : smoother dropdown fade + reveal/veil keyframes
# Step 5/5  pages/quotations/QuotationForm.tsx   : reveal wrapper lagana
#
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change2.ps1
# No backup is created.
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

$ui     = Join-Path $root "frontend/src/components/ui"
$design = Join-Path $root "frontend/src/components/quotations/design"
$css    = Join-Path $design "fields.css"
$form   = Join-Path $root "frontend/src/pages/quotations/QuotationForm.tsx"

foreach ($p in @($ui, $design, $css, $form)) {
  if (-not (Test-Path $p)) { throw "Code2 folder se chalao ($p nahi mila)." }
}

function N($s) { return $s.Replace("`r`n", "`n") }
function ReadText($path) { return ([IO.File]::ReadAllText($path)).Replace("`r`n", "`n") }
function Save($path, $text) { [IO.File]::WriteAllText($path, $text.Replace("`r`n", "`n"), $utf8) }

# ---------------------------------------------------------------- pre-check QuotationForm.tsx (kuch likhne se pehle)
$f = ReadText $form
$formDone = $f.Contains("QuotationRevealWrap")
if (-not $formDone) {
  $impOld = 'import { QuotationFormSkeleton } from "../../components/quotations/design/QuotationFormSkeleton";'
  $impNew = $impOld + "`n" + 'import { QuotationRevealWrap } from "../../components/quotations/design/QuotationRevealWrap";'
  $retOld = N @'
  if (initialLoading) {
    return (
      <DashboardLayout hideHeader>
        <QuotationFormSkeleton />
      </DashboardLayout>
    );
  }
'@
  $retNew = N @'
  const sawSkeletonRef = useRef(false);
  if (initialLoading) sawSkeletonRef.current = true;

  if (initialLoading) {
    return (
      <DashboardLayout hideHeader>
        <QuotationFormSkeleton />
      </DashboardLayout>
    );
  }
'@
  $openOld = "      <form`n        id=`"quotation-form`""
  $openNew = "      <QuotationRevealWrap withSkeleton={sawSkeletonRef.current}>`n      <form`n        id=`"quotation-form`""
  $closeOld = "      </form>"
  $closeNew = "      </form>`n      </QuotationRevealWrap>"

  foreach ($pair in @($impOld, $retOld, $openOld, $closeOld)) {
    if (-not $f.Contains($pair)) { throw "QuotationForm.tsx ka structure alag hai - manual check karo (nahi mila: $($pair.Substring(0, [Math]::Min(40, $pair.Length))))" }
  }
  if (([regex]::Matches($f, [regex]::Escape($closeOld))).Count -ne 1) { throw "QuotationForm.tsx me </form> ek se zyada hai - manual check karo." }
}

# ---------------------------------------------------------------- Step 1
Write-Host "Step 1/5: ui/fade-in-text.tsx (smoother)" -ForegroundColor Cyan
$code = @'
"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

export interface FadeInTextProps {
  children: ReactNode;
  className?: string;
  /** Delay before the fade starts, in seconds. */
  delay?: number;
}

const ENTER_DURATION_S = 0.7;
const ENTER_EASE = [0.22, 1, 0.36, 1] as const;

/**
 * FadeInText - same family as FadeThrough (fade + soft rise + light blur),
 * plays once whenever it mounts (page reload, route open). Respects
 * prefers-reduced-motion.
 */
export default function FadeInText({ children, className = "", delay = 0.08 }: FadeInTextProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      className={className}
      initial={
        shouldReduceMotion
          ? { opacity: 1 }
          : { opacity: 0, y: 8, filter: "blur(3px)" }
      }
      transition={
        shouldReduceMotion
          ? { duration: 0 }
          : { duration: ENTER_DURATION_S, ease: ENTER_EASE, delay }
      }
    >
      {children}
    </motion.div>
  );
}
'@
Save (Join-Path $ui "fade-in-text.tsx") ((N $code) + "`n")
Write-Host "   OK" -ForegroundColor Green

# ---------------------------------------------------------------- Step 2
Write-Host "Step 2/5: design/QuotationFormSkeleton.tsx (real layout jaisa)" -ForegroundColor Cyan
$code = @'
import React from "react";
import { Skeleton } from "@/components/ui/v-skeleton-12-utils/skeleton";

const card =
  "overflow-hidden rounded-[14px] border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05),0_4px_16px_rgba(15,23,42,0.04)]";
const tint =
  "bg-[linear-gradient(90deg,rgba(160,0,0,0.09)_0%,rgba(160,0,0,0.03)_100%)]";

const CardHead: React.FC<{ open?: boolean; title?: string }> = ({ open = false, title = "w-36" }) => (
  <div
    className={`flex items-center gap-3 px-4 py-[22px] ${tint} ${
      open ? "border-b border-[rgba(160,0,0,0.12)]" : ""
    }`}
  >
    <Skeleton className="h-6 w-6 rounded-md" />
    <Skeleton className={`h-4 ${title}`} />
    <Skeleton className="ml-auto h-3 w-3 rounded-full" />
  </div>
);

const Field: React.FC = () => (
  <div className="space-y-2">
    <Skeleton className="h-3 w-20" />
    <Skeleton className="h-11 w-full rounded-lg" />
  </div>
);

const STEP_TITLES = ["w-16", "w-14", "w-16", "w-12", "w-12", "w-12"];
const RIGHT_CARDS = ["w-24", "w-40", "w-32", "w-28", "w-28"];

/**
 * Reload skeleton - same structure as the real quotation form:
 * page title + create button, step flow card, tinted cards in two columns.
 * `decorative` is used when it is drawn as the fade-out veil over the form.
 */
export const QuotationFormSkeleton: React.FC<{ decorative?: boolean }> = ({ decorative = false }) => (
  <div
    className="q-skel-enter w-full max-w-full px-3 pb-4 pt-3 sm:px-6 sm:pb-5 sm:pt-4"
    {...(decorative
      ? { "aria-hidden": true }
      : { role: "status", "aria-label": "Loading quotation" })}
  >
    <div className="mb-5 flex items-center justify-between gap-3 border-b border-slate-200 pb-5">
      <div className="border-l-[5px] border-[#A00000] pl-3.5">
        <Skeleton className="h-9 w-64 max-w-full" />
      </div>
      <Skeleton className="h-[46px] w-44 rounded-[10px]" />
    </div>

    <div className={`${card} mb-6 px-5 py-5`}>
      <div className="grid grid-cols-3 gap-4 sm:grid-cols-6">
        {STEP_TITLES.map((w, i) => (
          <div key={i}>
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
              <Skeleton className="h-px flex-1" />
            </div>
            <Skeleton className={`mt-4 h-4 ${w}`} />
            <Skeleton className="mt-3 h-3 w-28 max-w-full" />
          </div>
        ))}
      </div>
    </div>

    <div className="grid w-full max-w-full grid-cols-1 items-start gap-6 lg:grid-cols-2">
      <div className="min-w-0 space-y-6">
        <div className={card}>
          <CardHead open title="w-20" />
          <div className="grid grid-cols-1 gap-x-3 gap-y-4 p-4 sm:grid-cols-2">
            {Array.from({ length: 6 }, (_, i) => (
              <Field key={i} />
            ))}
          </div>
        </div>
      </div>

      <div className="min-w-0 space-y-6">
        {RIGHT_CARDS.map((w, i) => (
          <div key={i} className={card}>
            <CardHead title={w} />
          </div>
        ))}
      </div>
    </div>
  </div>
);
'@
Save (Join-Path $design "QuotationFormSkeleton.tsx") ((N $code) + "`n")
Write-Host "   OK" -ForegroundColor Green

# ---------------------------------------------------------------- Step 3
Write-Host "Step 3/5: design/QuotationRevealWrap.tsx (crossfade)" -ForegroundColor Cyan
$code = @'
import React, { useState } from "react";
import { QuotationFormSkeleton } from "./QuotationFormSkeleton";

/**
 * Skeleton -> form crossfade: the form fades in while a copy of the skeleton
 * fades out on top of it, so there is no blank flash when loading finishes.
 * `withSkeleton` is only read when this wrapper mounts.
 */
export const QuotationRevealWrap: React.FC<{ withSkeleton: boolean; children: React.ReactNode }> = ({
  withSkeleton,
  children,
}) => {
  const [veilDone, setVeilDone] = useState(!withSkeleton);

  return (
    <div className="q-reveal">
      <div className={withSkeleton ? "q-reveal__page--enter" : undefined}>{children}</div>
      {!veilDone ? (
        <div className="q-reveal__veil" aria-hidden onAnimationEnd={() => setVeilDone(true)}>
          <QuotationFormSkeleton decorative />
        </div>
      ) : null}
    </div>
  );
};
'@
Save (Join-Path $design "QuotationRevealWrap.tsx") ((N $code) + "`n")
Write-Host "   OK" -ForegroundColor Green

# ---------------------------------------------------------------- Step 4
Write-Host "Step 4/5: design/fields.css (smoother dropdown + reveal)" -ForegroundColor Cyan
$t = ReadText $css
if ($t.Contains("q-smooth-v2")) {
  Write-Host "   (already applied - skip)" -ForegroundColor DarkGray
} else {
  $idx = $t.IndexOf("/* q-fade-through-in")
  if ($idx -ge 0) { $t = $t.Substring(0, $idx).TrimEnd("`n") + "`n" }
  $block = N @'

/* q-smooth-v2: dropdown option fade + skeleton -> form reveal */
@keyframes q-fade-through-in {
  from { opacity: 0; transform: translateY(5px); filter: blur(1.5px); }
  to   { opacity: 1; transform: translateY(0);   filter: blur(0); }
}

.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option-content,
.q-anchored-menu__option-label {
  animation: q-fade-through-in 0.6s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(2) .ant-select-item-option-content { animation-delay: 0.04s; }
.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(3) .ant-select-item-option-content { animation-delay: 0.08s; }
.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(4) .ant-select-item-option-content { animation-delay: 0.12s; }
.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(5) .ant-select-item-option-content { animation-delay: 0.16s; }
.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option:nth-child(n+6) .ant-select-item-option-content { animation-delay: 0.2s; }

@keyframes q-reveal-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes q-veil-out  { from { opacity: 1; } to { opacity: 0; } }
@keyframes q-skel-in   { from { opacity: 0; } to { opacity: 1; } }

.q-reveal { position: relative; }

/* backwards (not both): after the fade ends no animation stays on the form */
.q-reveal__page--enter { animation: q-reveal-in 0.6s ease-out backwards; }

.q-reveal__veil {
  position: absolute;
  inset: 0;
  z-index: 5;
  overflow: hidden;
  pointer-events: none;
  animation: q-veil-out 0.6s ease-out forwards;
}

.q-skel-enter { animation: q-skel-in 0.35s ease-out both; }

@media (prefers-reduced-motion: reduce) {
  .ant-select-dropdown .ant-select-item-option-content,
  .q-anchored-menu__option-label,
  .q-reveal__page--enter,
  .q-skel-enter {
    animation: none;
  }
  .q-reveal__veil { display: none; }
}
'@
  $t = $t.TrimEnd("`n") + "`n" + $block
  Save $css $t
  Write-Host "   OK" -ForegroundColor Green
}

# ---------------------------------------------------------------- Step 5
Write-Host "Step 5/5: pages/quotations/QuotationForm.tsx (reveal wrapper)" -ForegroundColor Cyan
if ($formDone) {
  Write-Host "   (already applied - skip)" -ForegroundColor DarkGray
} else {
  $f = $f.Replace($impOld, $impNew).Replace($retOld, $retNew).Replace($openOld, $openNew).Replace($closeOld, $closeNew)
  Save $form $f
  Write-Host "   OK" -ForegroundColor Green
}

Write-Host ""
Write-Host "Done. Browser hard refresh (Ctrl+F5): /app/quotations/add" -ForegroundColor Green
Write-Host " - Skeleton ab real form jaisa dikhega (title + button, steps, tinted cards)." -ForegroundColor Gray
Write-Host " - Loading khatam hone par skeleton aur form ek doosre me crossfade honge." -ForegroundColor Gray
Write-Host " - Card titles aur dropdown options ab zyada smooth (0.6-0.7s) fade-in honge." -ForegroundColor Gray
Write-Host "Speed: fade-in-text.tsx me ENTER_DURATION_S, fields.css me 0.6s badlo." -ForegroundColor Gray42s badlo." -ForegroundColor Gray