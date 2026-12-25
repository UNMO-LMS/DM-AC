# change4.ps1 - Month table ke right side par mahine ke din (sirf frontend). change3 ke baad chalayen.
# Run (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change4.ps1
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { $root = $PSScriptRoot }
$dir = Join-Path $root 'frontend/src/components/calendar'
if (-not (Test-Path (Join-Path $dir 'MonthView.tsx'))) { throw 'change4.ps1 ko Code2 folder (jis mein frontend hai) mein rakh kar chalayen.' }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$text = @{}; $crlf = @{}
$files = @{ tsx = 'MonthView.tsx'; css = 'monthView.css' }
foreach ($k in $files.Keys) {
  $raw = [IO.File]::ReadAllText((Join-Path $dir $files[$k]), $utf8)
  $crlf[$k] = $raw.Contains("`r`n")
  $text[$k] = $raw.Replace("`r`n", "`n")
}
if ($text.tsx.Contains('cal-month--days')) { Write-Host 'change4 pehle se laga hua hai. Kuch change nahi kiya.' -ForegroundColor Yellow; return }
if (-not $text.tsx.Contains('cal-month--framed')) { throw 'Pehle change3.ps1 chalayen. Kuch change nahi kiya.' }

function Swap([string]$old, [string]$new) {
  $o = $old.Replace("`r`n", "`n")
  $i = $text.tsx.IndexOf($o, [StringComparison]::Ordinal)
  if ($i -lt 0 -or $text.tsx.IndexOf($o, $i + 1, [StringComparison]::Ordinal) -ge 0) { throw "Code match nahi hua: $o  -- kuch change nahi kiya." }
  $text.tsx = $text.tsx.Remove($i, $o.Length).Insert($i, $new.Replace("`r`n", "`n"))
}

# ---- Module 1: header ----
Swap '<div className="cal-month cal-month--framed">' '<div className="cal-month cal-month--framed cal-month--days">'
Swap @'
          <div key={d}>{d}</div>
        ))}
      </div>
      <div className="cal-month__grid"
'@ @'
          <div key={d}>{d}</div>
        ))}
        <div className="cal-days">Days</div>
      </div>
      <div className="cal-month__grid"
'@

# ---- Module 2: har week ke right par us ke din ----
Swap @'
            </div>
            </Fragment>
'@ @'
            </div>
            {index % 7 === 6 && (
              <div className="cal-days">
                {cells.slice(index - 6, index + 1).map((d, i) =>
                  d.getMonth() === anchor.getMonth() ? (
                    <button key={i} type="button" disabled={!isWithinCalendarNavBounds(d)} className={isToday(d) ? "is-today" : ""} onClick={() => onSelectDay(d)}>
                      <span>{WEEKDAYS[i]} {d.getDate()}</span>
                      <b>{counts[index - 6 + i] || ""}</b>
                    </button>
                  ) : null,
                )}
              </div>
            )}
            </Fragment>
'@

# ---- Module 3: neeche mahine ke total din ----
Swap @'
            <span>{dayTotals[i] ? `${dayTotals[i]} items` : "-"}</span>
          </div>
        ))}
'@ @'
            <span>{dayTotals[i] ? `${dayTotals[i]} items` : "-"}</span>
          </div>
        ))}
        <div className="cal-days">
          <b>Month</b>
          <span>{new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate()} days</span>
        </div>
'@

# ---- Module 4: CSS ----
$css = @'

/* change4: right side par mahine ke din */
.calx .cal-month.cal-month--framed.cal-month--days .cal-month__week,
.calx .cal-month.cal-month--framed.cal-month--days .cal-month__grid,
.calx .cal-month.cal-month--framed.cal-month--days .cal-foot { grid-template-columns: 72px repeat(7, minmax(0, 1fr)) 96px !important; }
.calx .cal-month.cal-month--framed.cal-month--days .cal-month__grid > .cal-day:nth-child(n) { border-right: 1px solid #e5e7eb !important; }
.calx .cal-month.cal-month--days .cal-month__grid > .cal-days { display: flex; flex-direction: column; justify-content: center; padding: 3px 6px; border-bottom: 1px solid #e5e7eb; background: #fbf1f1; }
.calx .cal-month.cal-month--days .cal-month__grid > .cal-days button { display: flex; justify-content: space-between; align-items: center; height: 17px; padding: 0 5px; border-radius: 4px; font-size: 11px; line-height: 17px; color: #334155; white-space: nowrap; }
.calx .cal-month.cal-month--days .cal-month__grid > .cal-days button:hover { background: #fff; }
.calx .cal-month.cal-month--days .cal-month__grid > .cal-days button.is-today { background: #a00000; color: #fff; }
.cal-month--days .cal-days button b { font-weight: 700; }
@media (max-width: 767px) {
  .calx .cal-month.cal-month--framed.cal-month--days .cal-month__week,
  .calx .cal-month.cal-month--framed.cal-month--days .cal-month__grid,
  .calx .cal-month.cal-month--framed.cal-month--days .cal-foot { grid-template-columns: 38px repeat(7, minmax(0, 1fr)) !important; }
  .calx .cal-month.cal-month--days .cal-days { display: none !important; }
}
'@
$text.css = $text.css + $css.Replace("`r`n", "`n") + "`n"

foreach ($k in $files.Keys) {
  $out = $text[$k]
  if ($crlf[$k]) { $out = $out.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText((Join-Path $dir $files[$k]), $out, $utf8)
  Write-Host "Updated: frontend/src/components/calendar/$($files[$k])"
}
Write-Host 'change4 lag gaya. Browser refresh (Ctrl+F5) karen.' -ForegroundColor Green