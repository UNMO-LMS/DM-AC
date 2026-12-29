# change4.ps1 - animated search bar (frontend only). Run from Code2.
$ErrorActionPreference = "Stop"
$dir = Join-Path (Get-Location).Path "frontend\src\components\dashboard"
$utf8 = New-Object System.Text.UTF8Encoding($false)
$files = @{}
foreach ($n in "DashboardHero.tsx", "DashboardCommand.tsx", "dashboardPresets.css") {
  $p = Join-Path $dir $n
  if (-not (Test-Path $p)) { throw "$n not found. Run this from the Code2 folder." }
  $files[$n] = [IO.File]::ReadAllText($p).Replace("`r`n", "`n")
}
function Swap($name, $old, $new) {
  $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
  if ($files[$name].Contains($new)) { return }
  if (-not $files[$name].Contains($old)) { throw "Anchor not found in $name. No file was changed." }
  $files[$name] = $files[$name].Replace($old, $new)
}

# ---------- search bar: no Ctrl K label, rotating hint ----------
Swap "DashboardHero.tsx" @'
<span>Search anything...</span> <kbd>Ctrl K</kbd>
'@ @'
<SearchHint />
'@

Swap "DashboardHero.tsx" @'
function Bellbox() {
'@ @'
const HINTS = ["Search anything...", "Find a sales order", "Look up a customer", "Check stock for an item", "Open a job"];

function SearchHint() {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const id = window.setInterval(() => setI((n) => (n + 1) % HINTS.length), 3000);
    return () => window.clearInterval(id);
  }, [reduce]);
  return (
    <span className="dx-hint">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={i} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }} transition={{ duration: 0.25 }}>
          {HINTS[i]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function Bellbox() {
'@

Swap "DashboardHero.tsx" @'
import { useNavigate } from "react-router-dom";
'@ @'
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
'@

# ---------- panel grows out of the search bar ----------
Swap "DashboardCommand.tsx" @'
import { useEffect, useRef, useState } from "react";
'@ @'
import { useEffect, useLayoutEffect, useRef, useState } from "react";
'@

Swap "DashboardCommand.tsx" @'
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
'@ @'
  const [box, setBox] = useState<{ top: number; left: number; width: number; fromLeft: number; fromWidth: number } | null>(null);
  useLayoutEffect(() => {
    if (!open) {
      setBox(null);
      return;
    }
    const bar = Array.from(document.querySelectorAll<HTMLElement>(".dx-search")).find((el) => el.offsetWidth > 0);
    const r = bar?.getBoundingClientRect();
    const vw = window.innerWidth;
    const width = Math.min(576, vw - 24);
    const centre = r ? r.left + r.width / 2 : vw / 2;
    const left = Math.min(Math.max(12, centre - width / 2), vw - width - 12);
    const onScreen = r && r.top > 0 && r.top < window.innerHeight * 0.4;
    setBox({
      top: onScreen ? r.top : window.innerHeight * 0.14,
      left,
      width,
      fromLeft: onScreen ? r.left : left,
      fromWidth: onScreen ? r.width : width * 0.7,
    });
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
'@

Swap "DashboardCommand.tsx" @'
  if (!open) return null;
'@ @'
  if (!open || !box) return null;
'@

Swap "DashboardCommand.tsx" @'
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 560, damping: 40, mass: 0.5 }}
'@ @'
        style={{ position: "absolute", top: box.top }}
        initial={reduce ? false : { left: box.fromLeft, width: box.fromWidth, borderRadius: 28 }}
        animate={{ left: box.left, width: box.width, borderRadius: 20 }}
        transition={{ type: "spring", visualDuration: 0.32, bounce: 0.12 }}
'@

Swap "DashboardCommand.tsx" @'
          <kbd>ESC</kbd>
        </div>
        <div ref={listRef} className="dx-cmd-list">
'@ @'
          <kbd>ESC</kbd>
        </div>
        <motion.div style={{ overflow: "hidden" }} initial={reduce ? false : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} transition={{ delay: 0.14, duration: 0.25, ease: "easeOut" }}>
        <div ref={listRef} className="dx-cmd-list">
'@

Swap "DashboardCommand.tsx" @'
          ))}
        </div>
      </motion.div>
'@ @'
          ))}
        </div>
        </motion.div>
      </motion.div>
'@

# ---------- shade ----------
if (-not $files["dashboardPresets.css"].Contains("/* change4 search */")) {
  $files["dashboardPresets.css"] += @'

/* change4 search */
button.dx-search.dx-search { border: 1px solid rgba(148, 163, 184, .22); box-shadow: 0 2px 4px rgba(15, 23, 42, .06), 0 12px 28px -12px rgba(15, 23, 42, .28); cursor: text; transition: box-shadow .2s ease, translate .2s ease; }
button.dx-search.dx-search:hover { translate: 0 -1px; box-shadow: 0 3px 6px rgba(15, 23, 42, .08), 0 18px 34px -14px rgba(15, 23, 42, .34); }
.dx-hint { display: block; flex: 1; min-width: 0; overflow: hidden; text-align: left; white-space: nowrap; }
.dx-hint > span { display: block; }
.dx-cmd .dx-cmd-shade { background: rgba(15, 23, 42, .18); backdrop-filter: blur(3px); }
'@.Replace("`r`n", "`n")
}

foreach ($n in $files.Keys) { [IO.File]::WriteAllText((Join-Path $dir $n), $files[$n], $utf8) }
Write-Host "Done: animated search bar applied." -ForegroundColor Green