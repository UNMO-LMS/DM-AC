# change12.ps1 - Stock Allocation popup: theme buttons, View More animation, skeleton, toast (change11 ke baad)
$ErrorActionPreference = 'Stop'
$path = Join-Path (Get-Location).Path 'frontend\src\components\jobs\detail\JobGrnDetailsModal.tsx'
if (-not (Test-Path -LiteralPath $path)) { throw "File nahi mili: $path (Code2 folder se chalayen)" }
$raw = [System.IO.File]::ReadAllText($path)
if ($raw.Contains('gd-alloc')) { Write-Host 'change12 pehle se laga hua hai.' -ForegroundColor Yellow; return }
if (-not $raw.Contains('GD_CSS')) { throw 'Pehle change11.ps1 chalayen.' }
$t = $raw.Replace("`r`n", "`n")

function Patch([string]$text, [string]$pattern, [string]$replacement, [string]$label, [int]$expected = 1) {
  $re = New-Object System.Text.RegularExpressions.Regex($pattern)
  $found = $re.Matches($text).Count
  if ($found -ne $expected) { throw "Code match nahi hua: $label (mila $found, chahiye $expected). File change nahi hui." }
  return $re.Replace($text, $replacement)
}

# 1) Teen band (disabled) Allocate buttons: ab click par wajah ka toast
$t = Patch $t '<button(\s+)type="button"\s+disabled\s+className=\{jobAllocAllocateBtn\}\s+title="([^"]+)"' '<button$1type="button"$1aria-disabled="true"$1onClick={() => toast.error("$2")}$1className={`${jobAllocAllocateBtn} gd-alloc`}$1title="$2"' 'disabled buttons' 3

# 2) Asal Allocate button
$t = Patch $t 'onClick=\{handleLockResources\}(\s+)disabled=\{allocatingAll \|\| showResourcesAllocatedBadge \|\| !allCompleted\}\s+className=\{jobAllocAllocateBtn\}' 'onClick={(e) => {$1  if (!allCompleted) {$1    toast.error("Assign full required qty on every BOM line first");$1    return;$1  }$1  e.currentTarget.blur();$1  void handleLockResources();$1}}$1aria-disabled={!allCompleted}$1disabled={allocatingAll || showResourcesAllocatedBadge}$1className={`${jobAllocAllocateBtn} gd-alloc`}' 'allocate button'

# 3) View More / View Less: arrow ghoomta hai, section smoothly khulta aur band hota hai
$t = Patch $t 'w-2\.5 h-2\.5 text-\[#A00000\] transition-transform ' 'w-3.5 h-3.5 text-[#A00000] transition-transform duration-300 ' 'chevron'
$t = Patch $t '\{showTakenFromCustomer && \(\s*<section className="pt-1 animate-in fade-in duration-200">' ('<div className={`gd-collapse ${showTakenFromCustomer ? "gd-open" : ""}`}>' + "`n            <div>`n            <section className=`"pt-1`">") 'section start'
$t = Patch $t '(</section>)\n[ \t]*\)\}(\s*</div>\s*(\{/\*[^\n]*\*/\}\s*)?<div className="gd-foot)' ('$1' + "`n            </div>`n          </div>" + '$2') 'section end'

# 4) Skeleton + shimmer
$state = '$1' + "`n  const [gdReady, setGdReady] = useState(false);`n  useEffect(() => {`n    const timer = window.setTimeout(() => setGdReady(true), 500);`n    return () => window.clearTimeout(timer);`n  }, []);"
$t = Patch $t '(const \[showTakenFromCustomer, setShowTakenFromCustomer\] = useState\(false\);)' $state 'skeleton state'
$skel = @'
<div className="gd-body flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4" data-loading={!gdReady}>
          {!gdReady && (
            <div className="gd-skel space-y-4" aria-hidden="true">
              <div className="gd-shimmer h-24" />
              <div className="gd-shimmer h-6 w-44" />
              <div className="gd-shimmer h-32" />
              <div className="gd-shimmer h-10" />
            </div>
          )}
'@.Replace("`r`n", "`n")
$t = Patch $t '<div className="gd-body flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">' $skel.Replace('$', '$$') 'skeleton'

# 5) Theme styles
$css = @'
.gd-alloc{background:#a00000!important;box-shadow:none!important;border-radius:999px!important}
.gd-alloc:hover{background:#8a0000!important}
.gd-alloc[aria-disabled="true"]{opacity:.6}
.gd-foot button{color:#a00000!important;border-color:#a00000!important;background:#fff!important;min-width:96px}
.gd-foot button:hover{background:#a00000!important;color:#fff!important}
.gd-collapse{display:grid;grid-template-rows:0fr;opacity:0;visibility:hidden;transition:grid-template-rows .35s ease,opacity .25s ease,visibility .35s}
.gd-collapse>div{overflow:hidden;min-height:0}
.gd-collapse.gd-open{grid-template-rows:1fr;opacity:1;visibility:visible}
.gd-body>.gd-collapse{animation:none}
.gd-body>.gd-collapse:not(.gd-open){margin-top:0}
.gd-body[data-loading="true"]>*:not(.gd-skel){display:none}
.gd-shimmer{border-radius:10px;background:linear-gradient(90deg,#f0f0f0 25%,#fafafa 40%,#f0f0f0 60%);background-size:300% 100%;animation:gd-shine 1.1s linear infinite}
@keyframes gd-shine{from{background-position:100% 0}to{background-position:0 0}}
@media (prefers-reduced-motion:reduce){.gd-shimmer{animation:none}.gd-collapse{transition:none}}

'@.Replace("`r`n", "`n")
$t = Patch $t '(@keyframes gd-fade\{)' ($css.Replace('$', '$$') + '$1') 'css'

if ($raw.Contains("`r`n")) { $t = $t.Replace("`n", "`r`n") }
[System.IO.File]::WriteAllText($path, $t, (New-Object System.Text.UTF8Encoding($false)))
Write-Host 'change12 lag gaya.' -ForegroundColor Green