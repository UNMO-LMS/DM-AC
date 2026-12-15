# change4.ps1 - MODULE 4: component-level animation architecture (sidebar + dashboard push-resize). Frontend only.
#
# Pehle kya masla tha:
#   - Sidebar hover par DashboardLayout ka setState chalta tha -> Header + poora layout re-render
#   - Dashboard page ne overlay mode (change2) use kiya tha, yaani content resize nahi hota tha
#   - Animation start/stop ka koi isolated control nahi tha, charts har frame resize observe karte the
# Ab:
#   - Sidebar hover = ZERO React state. Sirf <html data-sidebar="open|closed"> badalta hai (rAF mein)
#   - Content column ka padding-left CSS variable --sidebar-w se chalta hai (80px <-> 280px), aside ke
#     saath SAME duration/easing -> dono sync mein resize hote hain (overlay nahi)
#   - <html data-sb-anim> sirf animation ke dauran lagta hai: charts par containment lagta hai taake
#     ResponsiveContainer (debounce 150ms) har frame chart ko dobara render na kare
#   - Header, Sidebar, StatCard, RangeChart React.memo mein; DashboardLayout ab hover par re-render nahi hota
#   - Dashboard ab push-layout use karta hai (overlaySidebar prop hata diya)
#   - Koi naya library nahi, backend/DB ko haath nahi lagaya
#
# Files changed:
#   frontend/src/components/layout/sidebarMotion.ts      (NEW - isolated animation controller)
#   frontend/src/components/layout/Sidebar.tsx
#   frontend/src/components/layout/DashboardLayout.tsx   (backup ke saath rewrite)
#   frontend/src/pages/dashboard/DashboardOverview.tsx
#   frontend/src/components/dashboard/StatCards.tsx
#   frontend/src/components/dashboard/RangeChart.tsx
#   frontend/src/index.css                               (chota CSS block append)
#
# Zaroori: change1.ps1 (sidebar CSS vars) pehle apply ho chuki ho.
# Run from Code2 folder:   .\change4.ps1      (dobara run karna safe hai: "Already applied")
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path

function P([string]$rel) { return (Join-Path $root $rel) }
$sbPath     = P 'frontend/src/components/layout/Sidebar.tsx'
$layoutPath = P 'frontend/src/components/layout/DashboardLayout.tsx'
$motionPath = P 'frontend/src/components/layout/sidebarMotion.ts'
$dashPath   = P 'frontend/src/pages/dashboard/DashboardOverview.tsx'
$statPath   = P 'frontend/src/components/dashboard/StatCards.tsx'
$rangePath  = P 'frontend/src/components/dashboard/RangeChart.tsx'
$cssPath    = P 'frontend/src/index.css'

foreach ($p in @($sbPath, $layoutPath, $dashPath, $statPath, $rangePath, $cssPath)) {
  if (-not (Test-Path $p)) { throw "File not found: $p - run this from the Code2 folder" }
}

function Read-Lf([string]$path) {
  $raw = [IO.File]::ReadAllText($path, $utf8)
  return @{ Text = $raw.Replace("`r`n", "`n"); Crlf = $raw.Contains("`r`n") }
}
function Write-Back([string]$path, [string]$text, [bool]$crlf) {
  if ($crlf) { $text = $text.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText($path, $text, $utf8)
}
function Replace-Once([string]$text, [string]$old, [string]$new, [string]$label) {
  $parts = $text.Split([string[]]@($old), [StringSplitOptions]::None)
  if ($parts.Count -ne 2) { throw "$label : expected exactly 1 match, found $($parts.Count - 1) - nothing changed" }
  return $parts[0] + $new + $parts[1]
}

# ---------- read everything first (koi bhi edit fail ho to kuch bhi write nahi hoga) ----------
$sb     = Read-Lf $sbPath
$layout = Read-Lf $layoutPath
$dash   = Read-Lf $dashPath
$stat   = Read-Lf $statPath
$range  = Read-Lf $rangePath
$css    = Read-Lf $cssPath

$doSb     = -not $sb.Text.Contains('sidebarMotion')
$doLayout = -not $layout.Text.Contains('dash-motion (change4)')
$doDash   = $dash.Text.Contains('<DashboardLayout overlaySidebar>')
$doStat   = -not $stat.Text.Contains('StatCardBase')
$doRange  = -not $range.Text.Contains('RangeChartBase')
$doCss    = -not $css.Text.Contains('smooth4:begin')
$doMotion = -not (Test-Path $motionPath)

if (-not ($doSb -or $doLayout -or $doDash -or $doStat -or $doRange -or $doCss -or $doMotion)) {
  Write-Host 'Already applied - nothing to do.' -ForegroundColor Yellow
  return
}

# ---------- 1) Sidebar.tsx ----------
if ($doSb) {
  $t = $sb.Text

  $t = Replace-Once $t @'
import React, { useCallback, useMemo, useState, useRef, useEffect } from 'react';
'@ @'
import React, { useCallback, useMemo, useState, useRef, useEffect } from 'react';
import { setSidebarOpen, resetSidebarMotion } from './sidebarMotion';
'@ 'Sidebar import'

  $t = Replace-Once $t @'
export const Sidebar: React.FC<SidebarProps> = ({ onHoverStateChange }) => {
  const [isSidebarHovered, setIsSidebarHovered] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const hoverTimerRef = useRef<number | null>(null);
  // React state sirf tab update hota hai jab parent (push-layout pages) ko hover state chahiye.
  const hoverCbRef = useRef(onHoverStateChange);
  hoverCbRef.current = onHoverStateChange;
'@ @'
const SidebarBase: React.FC<SidebarProps> = () => {
  // Hover ab React state nahi hai: sirf <html data-sidebar> badalta hai (sidebarMotion.ts).
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const hoverTimerRef = useRef<number | null>(null);
'@ 'Sidebar signature'

  $t = Replace-Once $t @'
  const applySidebarOpen = useCallback((open: boolean) => {
    document.documentElement.dataset.sidebar = open ? 'open' : 'closed';
    if (hoverCbRef.current) setIsSidebarHovered(open);
  }, []);
'@ @'
  const applySidebarOpen = useCallback((open: boolean) => {
    setSidebarOpen(open);
  }, []);
'@ 'Sidebar applySidebarOpen'

  $t = Replace-Once $t @'
      delete document.documentElement.dataset.sidebar;
'@ @'
      resetSidebarMotion();
'@ 'Sidebar cleanup'

  $t = Replace-Once $t @'
  useEffect(() => {
    onHoverStateChange?.(isSidebarHovered);
  }, [isSidebarHovered, onHoverStateChange]);

'@ '' 'Sidebar hover effect'

  $t = $t.TrimEnd("`n") + "`n`n// React.memo: parent re-render se Sidebar dobara render nahi hota (props hain hi nahi).`nexport const Sidebar = React.memo(SidebarBase);`n"
  $sb.Text = $t
}

# ---------- 2) StatCards.tsx / RangeChart.tsx -> React.memo ----------
if ($doStat) {
  $t = $stat.Text
  $t = Replace-Once $t 'export const StatCard: React.FC<StatCardData> = ({' 'const StatCardBase: React.FC<StatCardData> = ({' 'StatCard decl'
  $t = Replace-Once $t 'export const StatCardGrid: React.FC<{ cards: StatCardData[] }> = ({ cards }) => {' "export const StatCard = React.memo(StatCardBase);`n`nexport const StatCardGrid: React.FC<{ cards: StatCardData[] }> = ({ cards }) => {" 'StatCard memo'
  $stat.Text = $t
}
if ($doRange) {
  $t = $range.Text
  $t = Replace-Once $t 'export const RangeChart: React.FC<RangeChartProps> = ({' 'const RangeChartBase: React.FC<RangeChartProps> = ({' 'RangeChart decl'
  $t = $t.TrimEnd("`n") + "`n`nexport const RangeChart = React.memo(RangeChartBase);`n"
  $range.Text = $t
}

# ---------- 3) DashboardOverview.tsx: overlay hata do (push-resize wapas) ----------
if ($doDash) {
  $dash.Text = Replace-Once $dash.Text '<DashboardLayout overlaySidebar>' '<DashboardLayout>' 'Dashboard overlay prop'
}

# ---------- 4) index.css ----------
if ($doCss) {
  $block = @'

/* smooth4:begin (change4) - push-resize: content follows --sidebar-w, charts frozen during animation */
@media (min-width: 1024px) {
  .dash-content {
    padding-left: var(--sidebar-w);
    transition: padding-left var(--sb-duration) var(--sb-ease);
    will-change: padding-left;
  }
  .dash-content.dash-content--fs {
    padding-left: 0;
    transition: none;
    will-change: auto;
  }
}
/* animation ke dauran chart internals content ke layout se alag rehte hain (debounced resize baad mein) */
:root[data-sb-anim] .recharts-responsive-container {
  contain: layout paint style;
  overflow: hidden;
}
:root[data-sb-anim] .recharts-wrapper {
  pointer-events: none;
}
@media (prefers-reduced-motion: reduce) {
  .dash-content { transition: none !important; }
}
/* smooth4:end */
'@
  $css.Text = $css.Text.TrimEnd("`n") + "`n" + $block.Replace("`r`n", "`n")
}

# ---------- 5) DashboardLayout.tsx (backup + rewrite) ----------
$newLayout = @'
// dash-motion (change4): sidebar hover yahan koi state nahi chalata.
// Width/padding animation pure CSS hai (<html data-sidebar>), isliye Header/children re-render nahi hote.
import React, { useEffect, useState } from "react";
import { Header } from "./Header";
import { Sidebar } from "./Sidebar";
import { useActivityHeartbeat } from "../../hooks/useActivityHeartbeat";
import { SupportCenterModal } from "../support/SupportCenterModal";
import {
  DASHBOARD_BG_URL,
  preloadDashboardBg,
} from "../../lib/dashboardBg";

const MemoHeader = React.memo(Header);

interface DashboardLayoutProps {
  children: React.ReactNode;
  hideHeader?: boolean;
  disableScroll?: boolean;
  /** @deprecated ignored: sidebar ab hamesha content ko push/resize karta hai */
  overlaySidebar?: boolean;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children, hideHeader, disableScroll }) => {
  useActivityHeartbeat();
  const showBg = !hideHeader;
  const [isSupportOpen, setIsSupportOpen] = useState(false);

  const [isFullScreen, setIsFullScreen] = useState(() => typeof document !== "undefined" && !!document.fullscreenElement);

  useEffect(() => {
    const handleFS = () => setIsFullScreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", handleFS);
    return () => document.removeEventListener("fullscreenchange", handleFS);
  }, []);

  useEffect(() => {
    if (showBg) preloadDashboardBg();
  }, [showBg]);

  useEffect(() => {
    const handleOpenSupport = () => setIsSupportOpen(true);
    window.addEventListener("mrp:open-support", handleOpenSupport);
    return () => window.removeEventListener("mrp:open-support", handleOpenSupport);
  }, []);

  return (
    <div
      className={`min-h-screen flex w-full overflow-hidden relative ${showBg ? "bg-cover bg-center bg-no-repeat" : "bg-[#F8FAFC]"}`}
      style={
        showBg
          ? {
              backgroundColor: "#E8EEF4",
              backgroundImage: `url(${DASHBOARD_BG_URL})`,
            }
          : undefined
      }
    >
      {!isFullScreen && <Sidebar />}
      <div
        className={`dash-content flex-1 flex flex-col min-w-0 w-full ${disableScroll ? "overflow-hidden" : "overflow-y-auto"} overflow-x-hidden h-screen relative z-0 ${
          showBg ? "bg-transparent" : ""
        } ${isFullScreen ? "dash-content--fs" : ""}`}
      >
        {!hideHeader && <MemoHeader />}
        <main className={`flex-1 w-full relative ${showBg ? "bg-transparent" : "bg-[#F8FAFC]"}`}>
          {children}
        </main>
      </div>

      <SupportCenterModal isOpen={isSupportOpen} onClose={() => setIsSupportOpen(false)} />
    </div>
  );
};
'@

# ---------- 6) sidebarMotion.ts (NEW) ----------
$motionSrc = @'
// Isolated sidebar animation controller (change4).
// React se bahar chalta hai: sirf <html> ke data attributes badalta hai, CSS baqi sab animate karta hai.
//   data-sidebar="open|closed"  -> --sidebar-w (80px <-> 280px): aside width + content padding-left
//   data-sb-anim                -> sirf animation ke dauran (charts par containment, index.css smooth4)

const SB_DURATION_MS = 250; // index.css ke --sb-duration ke barabar
let rafId: number | null = null;
let doneTimer: number | null = null;

export function setSidebarOpen(open: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const next = open ? 'open' : 'closed';

  if (rafId !== null) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(() => {
    rafId = null;
    if (root.dataset.sidebar === next) return;
    root.dataset.sbAnim = '1';
    root.dataset.sidebar = next;
    if (doneTimer !== null) window.clearTimeout(doneTimer);
    doneTimer = window.setTimeout(() => {
      doneTimer = null;
      delete root.dataset.sbAnim;
    }, SB_DURATION_MS + 80);
  });
}

export function resetSidebarMotion(): void {
  if (typeof document === 'undefined') return;
  if (rafId !== null) cancelAnimationFrame(rafId);
  if (doneTimer !== null) window.clearTimeout(doneTimer);
  rafId = null;
  doneTimer = null;
  const root = document.documentElement;
  delete root.dataset.sidebar;
  delete root.dataset.sbAnim;
}
'@

# ---------- backups + writes (yahan tak koi edit fail nahi hua) ----------
$bk = P '.change-backups/change4'
New-Item -ItemType Directory -Force -Path $bk | Out-Null
foreach ($p in @($sbPath, $layoutPath, $dashPath, $statPath, $rangePath, $cssPath)) {
  Copy-Item -LiteralPath $p -Destination (Join-Path $bk ([IO.Path]::GetFileName($p))) -Force
}

if ($doSb)     { Write-Back $sbPath $sb.Text $sb.Crlf }
if ($doStat)   { Write-Back $statPath $stat.Text $stat.Crlf }
if ($doRange)  { Write-Back $rangePath $range.Text $range.Crlf }
if ($doDash)   { Write-Back $dashPath $dash.Text $dash.Crlf }
if ($doCss)    { Write-Back $cssPath $css.Text $css.Crlf }
if ($doLayout) { Write-Back $layoutPath ($newLayout.Replace("`r`n", "`n").TrimEnd("`n") + "`n") $layout.Crlf }
if ($doMotion) { Write-Back $motionPath ($motionSrc.Replace("`r`n", "`n").TrimEnd("`n") + "`n") $false }

Write-Host 'change4 applied:' -ForegroundColor Green
Write-Host '  sidebarMotion.ts  - isolated rAF animation controller (new)'
Write-Host '  Sidebar.tsx       - no hover state, React.memo'
Write-Host '  DashboardLayout   - no re-render on hover, memo Header, CSS-driven push resize'
Write-Host '  Dashboard         - overlay removed, content resizes with sidebar'
Write-Host '  StatCard/RangeChart - React.memo'
Write-Host '  index.css         - smooth4 block'
Write-Host "Backups: $bk" -ForegroundColor DarkGray
Write-Host 'Ab dev server restart/refresh karo (npm run dev), phir sidebar hover test karo.' -ForegroundColor Cyan