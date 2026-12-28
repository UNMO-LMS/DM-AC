# change5.ps1 - Calendar: smooth checkbox spinner using LoadingIndicator component (frontend only)
# Run AFTER change3.ps1, from the project root:  powershell -ExecutionPolicy Bypass -File .\change5.ps1
$ErrorActionPreference = 'Stop'

$src = Join-Path (Get-Location).Path 'frontend\src'
$calsPath = Join-Path $src 'components\calendar\MyCalendars.tsx'
$uiDir = Join-Path $src 'components\ui'
$utilDir = Join-Path $uiDir 'loading-indicator-utils'
if (-not (Test-Path -LiteralPath $calsPath)) { throw "Not found: $calsPath  (run change3.ps1 first, from the project root)" }
$utf8 = New-Object System.Text.UTF8Encoding($false)
function To-Lf($text) { return $text.Replace("`r`n", "`n") }
function Save($path, $text) { [IO.File]::WriteAllText($path, (To-Lf $text) + "`n", $utf8); Write-Host "  updated: $path" }

$cals = To-Lf ([IO.File]::ReadAllText($calsPath, $utf8))

# ---------- Module 1: MyCalendars.tsx (use the new spinner) ----------
if (-not $cals.Contains('LoadingIndicator')) {
    $pattern = '(?s)<svg aria-hidden viewBox="0 0 16 16".*?</svg>'
    $import = 'import { CAL_COLORS, layerColor } from "../../lib/calendarTheme";'
    $delay = 'Math.max(0, 400 - '
    if (-not [regex]::IsMatch($cals, $pattern) -or -not $cals.Contains($import) -or -not $cals.Contains($delay)) { throw 'Checkbox spinner code not found (run change3.ps1 first). Nothing was changed.' }
    $cals = [regex]::Replace($cals, $pattern, '<span style={{ color }}><LoadingIndicator size="xs" className="text-inherit" /></span>')
    $cals = $cals.Replace($import, "import { LoadingIndicator } from `"@/components/ui/loading-indicator`";`n$import")
    # spinner ko poora ek chakkar dikhane ka waqt
    $cals = $cals.Replace($delay, 'Math.max(0, 700 - ').Replace('400ms', '700ms')
}

New-Item -ItemType Directory -Force -Path $utilDir | Out-Null

# ---------- Module 2: components/ui/loading-indicator.tsx ----------
$indicator = @'
"use client";

import { useId } from "react";

import { cx, sortCx } from "@/components/ui/loading-indicator-utils/cx";
import "@/components/ui/loading-indicator-utils/spin.css";

export const styles = sortCx({
  sizes: {
    xs: { root: "gap-2", label: "text-sm font-medium", spinner: "size-4" },
    sm: { root: "gap-4", label: "text-sm font-medium", spinner: "size-8" },
    md: { root: "gap-4", label: "text-sm font-medium", spinner: "size-12" },
    lg: { root: "gap-4", label: "text-lg font-medium", spinner: "size-14" },
    xl: { root: "gap-5", label: "text-lg font-medium", spinner: "size-16" },
  },
});

export interface LoadingIndicatorProps {
  /** Visual style. @default 'line-simple' */
  type?: "line-simple" | "line-spinner" | "dot-circle";
  /** `xs` is a 16px spinner meant to sit inline. @default 'sm' */
  size?: keyof typeof styles.sizes;
  /** Optional text label. */
  label?: string;
  /** Spinner and label side by side. @default false */
  inline?: boolean;
  /** Extra classes, e.g. a text color (the spinner uses currentColor). */
  className?: string;
}

export const LoadingIndicator = ({ type = "line-simple", size = "sm", label, inline = false, className }: LoadingIndicatorProps) => {
  const gradientId = useId();

  const renderSpinner = () => {
    if (type === "line-spinner") {
      return (
        <svg aria-hidden="true" className="size-full" viewBox="0 0 32 32" fill="none">
          <circle className="stroke-current" cx="16" cy="16" r="14" strokeWidth="4" strokeDashoffset="40" strokeDasharray="100" strokeLinecap="round" />
        </svg>
      );
    }

    if (type === "dot-circle") {
      return (
        <svg aria-hidden="true" className="size-full" viewBox="0 0 36 36" fill="none">
          <path
            d="M34 18C34 15.8989 33.5861 13.8183 32.7821 11.8771C31.978 9.93586 30.7994 8.17203 29.3137 6.68629C27.828 5.20055 26.0641 4.022 24.1229 3.21793C22.1817 2.41385 20.1011 2 18 2C15.8988 2 13.8183 2.41385 11.8771 3.21793C9.93585 4.022 8.17203 5.20055 6.68629 6.68629C5.20055 8.17203 4.022 9.93586 3.21793 11.8771C2.41385 13.8183 2 15.8989 2 18"
            stroke={`url(#${gradientId}-0)`}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="0.1 8"
          />
          <path
            d="M3.21793 24.1229C4.022 26.0641 5.20055 27.828 6.68629 29.3137C8.17203 30.7994 9.93585 31.978 11.8771 32.7821C13.8183 33.5861 15.8988 34 18 34C20.1011 34 22.1817 33.5861 24.1229 32.7821C26.0641 31.978 27.828 30.7994 29.3137 29.3137C30.7994 27.828 31.978 26.0641 32.7821 24.1229"
            stroke={`url(#${gradientId}-1)`}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="0.1 8"
          />
          <defs>
            <linearGradient id={`${gradientId}-0`} x1="34" y1="18" x2="2" y2="18" gradientUnits="userSpaceOnUse">
              <stop stopColor="currentColor" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0.5" />
            </linearGradient>
            <linearGradient id={`${gradientId}-1`} x1="33" y1="23.5" x2="3" y2="24" gradientUnits="userSpaceOnUse">
              <stop stopOpacity="0" stopColor="currentColor" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0.48" />
            </linearGradient>
          </defs>
        </svg>
      );
    }

    return (
      <svg aria-hidden="true" className="size-full" viewBox="0 0 32 32" fill="none">
        <circle cx="16" cy="16" r="14" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
        <circle className="stroke-current" cx="16" cy="16" r="14" fill="none" strokeWidth="4" strokeDashoffset="75" strokeDasharray="100" strokeLinecap="round" />
      </svg>
    );
  };

  return (
    <span
      role="status"
      aria-live="polite"
      aria-label={label ?? "Loading"}
      className={cx("flex items-center justify-center text-[#A00000]", inline ? "flex-row" : "flex-col", styles.sizes[size].root, className)}
    >
      {/* HTML span ghoomta hai (svg nahi), is se busy page par bhi rotation smooth rehti hai */}
      <span className={cx("ampra-spin block shrink-0", styles.sizes[size].spinner)}>{renderSpinner()}</span>
      {label && <span className={cx("text-slate-600", styles.sizes[size].label)}>{label}</span>}
    </span>
  );
};

export default LoadingIndicator;
'@

# ---------- Module 3: loading-indicator-utils/cx.ts ----------
$cx = @'
import { cn } from "@/lib/utils";

export const cx = cn;

export function sortCx<T>(value: T): T {
  return value;
}
'@

# ---------- Module 4: loading-indicator-utils/spin.css ----------
$spin = @'
.ampra-spin { animation: ampra-spin .7s linear infinite; transform-origin: 50% 50%; will-change: transform; }
@keyframes ampra-spin { to { transform: rotate(360deg); } }
/* Calendar "reduced motion" mein sab animation band karta hai; loader phir bhi ghoomna chahiye (dheere) */
@media (prefers-reduced-motion: reduce) {
  .ampra-spin, .calx .ampra-spin { animation: ampra-spin 1.5s linear infinite !important; }
}
'@

# ---------- Module 5: loading-indicator-demo.tsx ----------
$demo = @'
import LoadingIndicator from "@/components/ui/loading-indicator";

export default function LoadingIndicatorDemo() {
  return (
    <div className="flex flex-col items-start gap-8 md:flex-row md:gap-16">
      <LoadingIndicator type="line-simple" size="md" label="Loading..." />
      <LoadingIndicator type="line-spinner" size="md" label="Loading..." />
      <LoadingIndicator type="dot-circle" size="md" label="Loading..." />
    </div>
  );
}
'@

Save (Join-Path $utilDir 'cx.ts') $cx
Save (Join-Path $utilDir 'spin.css') $spin
Save (Join-Path $uiDir 'loading-indicator.tsx') $indicator
Save (Join-Path $uiDir 'loading-indicator-demo.tsx') $demo
[IO.File]::WriteAllText($calsPath, $cals, $utf8)
Write-Host 'Done. Refresh the page.' -ForegroundColor Green