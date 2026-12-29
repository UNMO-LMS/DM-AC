# change5.ps1 - lighter search backdrop + close animation (frontend only). Needs change4. Run from Code2.
$ErrorActionPreference = "Stop"
$dir = Join-Path (Get-Location).Path "frontend\src\components\dashboard"
$utf8 = New-Object System.Text.UTF8Encoding($false)
$files = @{}
foreach ($n in "DashboardCommand.tsx", "dashboardPresets.css") {
  $p = Join-Path $dir $n
  if (-not (Test-Path $p)) { throw "$n not found. Run this from the Code2 folder." }
  $files[$n] = [IO.File]::ReadAllText($p).Replace("`r`n", "`n")
}
function Swap($name, $old, $new) {
  $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
  if ($files[$name].Contains($new)) { return }
  if (-not $files[$name].Contains($old)) { throw "Anchor not found in $name (run change4.ps1 first). No file was changed." }
  $files[$name] = $files[$name].Replace($old, $new)
}

Swap "DashboardCommand.tsx" @'
import { motion, useReducedMotion } from "motion/react";
'@ @'
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
'@

# keep the position while the panel is closing
Swap "DashboardCommand.tsx" @'
    if (!open) {
      setBox(null);
      return;
    }
    const bar
'@ @'
    if (!open) return;
    const bar
'@

Swap "DashboardCommand.tsx" @'
  if (!open || !box) return null;

  return createPortal(
    <div className="dx-cmd">
      <button type="button" aria-label="Close search" className="dx-cmd-shade" onClick={() => onOpenChange(false)} />
'@ @'
  return createPortal(
    <AnimatePresence onExitComplete={() => setBox(null)}>
      {open && box && (
    <motion.div key="cmd" className="dx-cmd" exit={{ pointerEvents: "none" }}>
      <motion.button type="button" aria-label="Close search" className="dx-cmd-shade" onClick={() => onOpenChange(false)}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} />
'@

Swap "DashboardCommand.tsx" @'
        transition={{ type: "spring", visualDuration: 0.32, bounce: 0.12 }}
'@ @'
        exit={reduce ? { opacity: 0 } : { left: box.fromLeft, width: box.fromWidth, borderRadius: 28, opacity: 0, transition: { duration: 0.28, ease: "easeInOut", opacity: { delay: 0.18, duration: 0.1 } } }}
        transition={{ type: "spring", visualDuration: 0.32, bounce: 0.12 }}
'@

Swap "DashboardCommand.tsx" @'
animate={{ height: "auto", opacity: 1 }} transition
'@ @'
animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0, transition: { duration: reduce ? 0 : 0.2 } }} transition
'@

Swap "DashboardCommand.tsx" @'
      </motion.div>
    </div>,
    document.body,
'@ @'
      </motion.div>
    </motion.div>
      )}
    </AnimatePresence>,
    document.body,
'@

Swap "dashboardPresets.css" @'
background: rgba(15, 23, 42, .18); backdrop-filter: blur(3px);
'@ @'
background: rgba(15, 23, 42, .06); backdrop-filter: none;
'@

foreach ($n in $files.Keys) { [IO.File]::WriteAllText((Join-Path $dir $n), $files[$n], $utf8) }
Write-Host "Done: lighter shade and close animation applied." -ForegroundColor Green