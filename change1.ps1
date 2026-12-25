# change6.ps1 - Days column patla, har box mein sirf number, hover effect (sirf frontend). change4 ke baad.
# Run (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change6.ps1
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { $root = $PSScriptRoot }
$dir = Join-Path $root 'frontend/src/components/calendar'
if (-not (Test-Path (Join-Path $dir 'MonthView.tsx'))) { throw 'change6.ps1 ko Code2 folder (jis mein frontend hai) mein rakh kar chalayen.' }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$text = @{}; $crlf = @{}
$files = @{ tsx = 'MonthView.tsx'; css = 'monthView.css' }
foreach ($k in $files.Keys) {
  $raw = [IO.File]::ReadAllText((Join-Path $dir $files[$k]), $utf8)
  $crlf[$k] = $raw.Contains("`r`n")
  $text[$k] = $raw.Replace("`r`n", "`n")
}
if ($text.css.Contains('/* change6')) { Write-Host 'change6 pehle se laga hua hai. Kuch change nahi kiya.' -ForegroundColor Yellow; return }
if (-not $text.tsx.Contains('cal-month--days')) { throw 'Pehle change3.ps1 aur change4.ps1 chalayen. Kuch change nahi kiya.' }

function Swap([string]$old, [string]$new) {
  $o = $old.Replace("`r`n", "`n")
  $i = $text.tsx.IndexOf($o, [StringComparison]::Ordinal)
  if ($i -lt 0 -or $text.tsx.IndexOf($o, $i + 1, [StringComparison]::Ordinal) -ge 0) { throw "Code match nahi hua: $o  -- kuch change nahi kiya." }
  $text.tsx = $text.tsx.Remove($i, $o.Length).Insert($i, $new.Replace("`r`n", "`n"))
}

# ---- Module 1: box mein sirf number (items ki ginti hover tooltip mein) ----
Swap 'className={isToday(d) ? "is-today" : ""} onClick={() => onSelectDay(d)}>' 'className={isToday(d) ? "is-today" : ""} title={`${d.toDateString()} - ${counts[index - 6 + i]} items`} aria-label={`${d.toDateString()}, ${counts[index - 6 + i]} items`} onClick={() => onSelectDay(d)}>'
Swap @'
                      <span>{WEEKDAYS[i]} {d.getDate()}</span>
                      <b>{counts[index - 6 + i] || ""}</b>
'@ @'
                      {d.getDate()}
'@
Swap '<span>{new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate()} days</span>' '<span>{new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate()}</span>'

# ---- Module 2: kam width, chhote boxes, hover ----
$css = @'

/* change6: patla Days column, number boxes, hover */
.calx .cal-month.cal-month--framed.cal-month--days .cal-month__week,
.calx .cal-month.cal-month--framed.cal-month--days .cal-month__grid,
.calx .cal-month.cal-month--framed.cal-month--days .cal-foot { grid-template-columns: 72px repeat(7, minmax(0, 1fr)) 60px !important; }
.calx .cal-month.cal-month--days .cal-month__grid > .cal-days { display: grid; grid-template-columns: repeat(2, 24px); justify-content: center; align-content: center; gap: 3px; padding: 2px; }
.calx .cal-month.cal-month--days .cal-month__grid > .cal-days button { justify-content: center; width: 24px; height: 24px; padding: 0; border: 1px solid #eadada; border-radius: 6px; background: #fff; font-weight: 600; transition: transform .15s, box-shadow .15s, background-color .15s, border-color .15s; }
.calx .cal-month.cal-month--days .cal-month__grid > .cal-days button.is-today { background: #a00000; border-color: #a00000; color: #fff; }
.calx .cal-month.cal-month--days .cal-month__grid > .cal-days button:hover:not(:disabled) { transform: scale(1.15); border-color: #a00000; box-shadow: 0 3px 8px rgba(160,0,0,.22); }
.calx .cal-month.cal-month--days .cal-month__grid > .cal-days button:hover:not(:disabled):not(.is-today) { background: #fceaea; color: #a00000; }
.calx .cal-month.cal-month--days .cal-month__grid > .cal-day { transition: background-color .15s, box-shadow .15s; }
.calx .cal-month.cal-month--days .cal-month__grid > .cal-day:hover { background: #fdf3f3 !important; box-shadow: inset 0 0 0 2px rgba(160,0,0,.35) !important; }
@media (max-width: 767px) {
  .calx .cal-month.cal-month--framed.cal-month--days .cal-month__week,
  .calx .cal-month.cal-month--framed.cal-month--days .cal-month__grid,
  .calx .cal-month.cal-month--framed.cal-month--days .cal-foot { grid-template-columns: 38px repeat(7, minmax(0, 1fr)) !important; }
}
@media (prefers-reduced-motion: reduce) { .calx .cal-month.cal-month--days .cal-month__grid > .cal-days button { transition: none; transform: none !important; } }
'@
$text.css = $text.css + $css.Replace("`r`n", "`n") + "`n"

foreach ($k in $files.Keys) {
  $out = $text[$k]
  if ($crlf[$k]) { $out = $out.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText((Join-Path $dir $files[$k]), $out, $utf8)
  Write-Host "Updated: frontend/src/components/calendar/$($files[$k])"
}
Write-Host 'change6 lag gaya. Browser refresh (Ctrl+F5) karen.' -ForegroundColor Green