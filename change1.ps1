# change24.ps1 - Team Chat: animated search (rotating hints, text vanishes on Enter / Esc / X).
# Frontend only. Run from the Code2 folder.
# Apply: .\change24.ps1     Undo: .\change24.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Lf([string]$s) { $s.Replace("`r`n", "`n") }
$sidebar = Join-Path $root "frontend\src\components\chat\ConversationSidebar.tsx"
$css = Join-Path $root "frontend\src\components\chat\teamChat.css"
$comp = Join-Path $root "frontend\src\components\chat\VanishSearch.tsx"

$steps = @(
@{ Name = "Sidebar: import"; Old = (Lf @'
import { SidebarSkeleton } from "./ChatSkeleton";

'@); New = (Lf @'
import { SidebarSkeleton } from "./ChatSkeleton";
import { VanishSearch } from "./VanishSearch";

'@) },
@{ Name = "Sidebar: antd import"; Old = (Lf @'
Flex, Input, Switch
'@); New = (Lf @'
Flex, Switch
'@) },
@{ Name = "Sidebar: search box"; Old = (Lf @'
          <Input
            allowClear
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            prefix={<Search className="w-[13px] h-[13px] text-[var(--tc-muted)]" />}
            placeholder={
                conversations.find((c) => c.id === activeConversationId)?.type === "direct"
                  ? "Search direct or group..."
                  : "Search jobs, people, or @mentions..."
              }
            aria-label="Search conversations"
            className="flex-1 min-w-0 !h-[29px] !px-2 !bg-[var(--tc-input)] [&_input]:text-ellipsis"
          />

'@); New = (Lf @'
          <VanishSearch
            value={search}
            onChange={setSearch}
            placeholders={
              conversations.find((c) => c.id === activeConversationId)?.type === "direct"
                ? ["Search direct or group...", "Find a teammate...", "Try \"Quality Team\""]
                : ["Search jobs, people, or @mentions...", "Find a job chat...", "Find a teammate..."]
            }
          />

'@) }
)
$component = (Lf @'
import React, { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Search pill with rotating placeholders. Enter, Escape or the X makes the text vanish as particles. */
export const VanishSearch: React.FC<{ value: string; onChange: (v: string) => void; placeholders: string[] }> = ({ value, onChange, placeholders }) => {
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useRef(0);

  useEffect(() => {
    if (calm()) return;
    const t = setInterval(() => setIndex((i) => i + 1), 3000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const vanish = () => {
    const el = input.current;
    const cv = canvas.current;
    const ctx = cv?.getContext("2d", { willReadFrequently: true });
    onChange("");
    el?.focus();
    if (!el || !cv || !ctx || !value || calm()) return;
    cancelAnimationFrame(frame.current);
    const w = (cv.width = el.clientWidth);
    const h = (cv.height = el.clientHeight);
    const style = getComputedStyle(el);
    ctx.font = `${style.fontSize} ${style.fontFamily}`;
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#a8101c";
    ctx.fillText(value, 0, h / 2);
    const data = ctx.getImageData(0, 0, w, h).data;
    let dots: { x: number; y: number; r: number }[] = [];
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) if (data[(y * w + x) * 4 + 3] > 90) dots.push({ x, y, r: 1.3 });
    let edge = Math.min(w, ctx.measureText(value).width);
    const step = () => {
      edge -= 5;
      ctx.clearRect(0, 0, w, h);
      dots = dots.filter((d) => d.r > 0);
      for (const d of dots) {
        if (d.x >= edge) {
          d.x += Math.random() * 2 - 0.6;
          d.y += Math.random() * 2 - 1;
          d.r -= 0.07 * Math.random();
        }
        if (d.r > 0) ctx.fillRect(d.x, d.y, d.r, d.r);
      }
      if (dots.length && edge > -150) frame.current = requestAnimationFrame(step);
      else ctx.clearRect(0, 0, w, h);
    };
    step();
  };

  const text = placeholders[index % placeholders.length];
  return (
    <div className="tc-search">
      <Search className="w-[13px] h-[13px] shrink-0" />
      <div className="relative flex-1 min-w-0 h-full">
        <input
          ref={input}
          value={value}
          onChange={(e) => {
            cancelAnimationFrame(frame.current);
            canvas.current?.getContext("2d")?.clearRect(0, 0, canvas.current.width, canvas.current.height);
            onChange(e.target.value);
          }}
          onKeyDown={(e) => (e.key === "Enter" || e.key === "Escape") && vanish()}
          aria-label="Search conversations"
        />
        <canvas ref={canvas} aria-hidden="true" />
        {!value && (
          <span key={text} className="tc-search-hint" aria-hidden="true">
            {text}
          </span>
        )}
      </div>
      {value && (
        <button type="button" onClick={vanish} aria-label="Clear search">
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
  );
};

'@)
$style = (Lf @'

/* Animated sidebar search */
.tc-search { flex: 1; min-width: 0; height: 32px; display: flex; align-items: center; gap: 7px; padding: 0 10px; border-radius: 999px; background: #fff; border: 1px solid #fadadd; color: var(--tc-muted); transition: box-shadow 200ms, background-color 200ms; }
.tc-search:focus-within { background: #fff5f5; box-shadow: 0 0 0 3px #fadadd; }
.tc-search input { width: 100%; height: 100%; border: 0; outline: 0; background: transparent; color: var(--tc-heading); font-size: var(--tc-text-body); }
.tc-search canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.tc-search-hint { position: absolute; inset: 0; display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; line-height: 30px; font-size: var(--tc-text-body); pointer-events: none; animation: tc-hint 3000ms ease both; }
.tc-search button { display: grid; place-items: center; }
@keyframes tc-hint { 0% { opacity: 0; transform: translateY(8px); } 12%, 88% { opacity: 1; transform: none; } 100% { opacity: 0; transform: translateY(-10px); } }
@media (prefers-reduced-motion: reduce) { .tc-search-hint { animation: none; } }

'@)

foreach ($p in @($sidebar, $css)) { if (-not (Test-Path $p)) { throw "Not found: $p. Run this from the Code2 folder." } }
$s = [System.IO.File]::ReadAllText($sidebar); $c = [System.IO.File]::ReadAllText($css)
$sCrlf = $s.Contains("`r`n"); $cCrlf = $c.Contains("`r`n")
$s = Lf $s; $c = Lf $c

# Undo reverses only this change, so other changes to the same files stay.
if ($Undo) {
    if (-not (Test-Path $comp)) { Write-Host "change24 is not applied." -ForegroundColor Yellow; return }
    foreach ($st in $steps) { $s = $s.Replace($st.New, $st.Old) }
    $c = $c.Replace($style, "")
} else {
    if (Test-Path $comp) { Write-Host "change24 is already applied." -ForegroundColor Yellow; return }
    foreach ($st in $steps) {
        if (-not $s.Contains($st.Old)) { throw "Step '$($st.Name)' did not match. Nothing was changed." }
        $s = $s.Replace($st.Old, $st.New)
        Write-Host "  ok  $($st.Name)"
    }
    $c = $c + $style
}
if ($sCrlf) { $s = $s.Replace("`n", "`r`n") }
if ($cCrlf) { $c = $c.Replace("`n", "`r`n") }
[System.IO.File]::WriteAllText($sidebar, $s, $utf8)
[System.IO.File]::WriteAllText($css, $c, $utf8)
if ($Undo) { Remove-Item $comp; Write-Host "change24 undone." -ForegroundColor Yellow }
else { [System.IO.File]::WriteAllText($comp, $component, $utf8); Write-Host "change24 applied." -ForegroundColor Green }