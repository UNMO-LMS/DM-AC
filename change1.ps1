<#
  change7.ps1  -  Quotation left column: ek hi scrollbar + "end tak scroll, phir chipko" (frontend only)

  Files :
    1) frontend\src\components\quotations\design\layout.css     (inner scroll hataya)
    2) frontend\src\pages\quotations\QuotationForm.tsx          (top = min(92, screen - height - 16))

  Usage:
    .\change7.ps1 -DryRun
    .\change7.ps1
    .\change7.ps1 -Undo
#>
param([switch]$DryRun, [switch]$Undo)

$root   = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$css    = Join-Path $root 'frontend\src\components\quotations\design\layout.css'
$tsx    = Join-Path $root 'frontend\src\pages\quotations\QuotationForm.tsx'
$logRoot = Join-Path (Split-Path $root -Parent) 'Code2-sync-logs'
foreach ($f in $css, $tsx) { if (-not (Test-Path -LiteralPath $f)) { Write-Host "File nahi mili: $f" -ForegroundColor Red; exit 1 } }

if ($Undo) {
  $last = Get-ChildItem -LiteralPath $logRoot -Directory -Filter 'change7-*' -ErrorAction SilentlyContinue | Sort-Object Name | Select-Object -Last 1
  if (-not $last) { Write-Host "Koi backup nahi mila." -ForegroundColor Red; exit 1 }
  Copy-Item -LiteralPath (Join-Path $last.FullName 'layout.css')       -Destination $css -Force
  Copy-Item -LiteralPath (Join-Path $last.FullName 'QuotationForm.tsx') -Destination $tsx -Force
  Write-Host "Wapas kar diya: $($last.Name)" -ForegroundColor Green; exit 0
}

function Read-Text([string]$p) {
  $b = [System.IO.File]::ReadAllBytes($p)
  [pscustomobject]@{ Bom = ($b.Length -ge 3 -and $b[0] -eq 0xEF -and $b[1] -eq 0xBB -and $b[2] -eq 0xBF); Text = [System.IO.File]::ReadAllText($p) }
}
function Write-Text([string]$p, [string]$t, [bool]$bom) {
  [System.IO.File]::WriteAllText($p, $t, (New-Object System.Text.UTF8Encoding($bom)))
}

$c = Read-Text $css
$t = Read-Text $tsx
$nl = if ($t.Text.Contains("`r`n")) { "`r`n" } else { "`n" }

# ---- 1) CSS: inner scroll hatao
$cssPat = '\s*max-height: calc\(100vh - \d+px\);\s*overflow-y: auto;\s*overflow-x: clip;\s*scrollbar-width: thin;'
$cssNeeded = [regex]::IsMatch($c.Text, $cssPat)
if ($cssNeeded -and -not $c.Text.Contains('change4: sticky left column')) { Write-Host "change4 block nahi mila. Pehle change4.ps1 chalao." -ForegroundColor Red; exit 1 }

# ---- 2) TSX: effect
$marker = 'change7: sticky-bottom left column'
$tsxDone = $t.Text.Contains($marker)
$anchor = '(\r?\n)[ \t]*const \[quotedDate, setQuotedDate\] = useState\(""\);'
$anchorOk = [regex]::Matches($t.Text, $anchor).Count -eq 1
if (-not $tsxDone -and -not $anchorOk) { Write-Host "QuotationForm.tsx mein quotedDate useState wali line nahi mili. Mujhe batao." -ForegroundColor Red; exit 1 }

$effect = @'

  // change7: sticky-bottom left column (ek hi scrollbar; lamba ho to end tak page ke saath scroll, phir chipak jaye)
  useEffect(() => {
    let el: HTMLElement | null = null;
    let ro: ResizeObserver | null = null;
    const apply = () => {
      if (!el) return;
      el.style.top = Math.min(92, window.innerHeight - el.offsetHeight - 16) + "px";
    };
    const attach = () => {
      const found = document.querySelector<HTMLElement>("#quotation-form .q-left-col");
      if (found && found !== el) {
        ro?.disconnect();
        el = found;
        ro = new ResizeObserver(apply);
        ro.observe(el);
      }
      apply();
    };
    attach();
    window.addEventListener("resize", apply);
    const timer = window.setInterval(attach, 1000);
    return () => {
      window.removeEventListener("resize", apply);
      window.clearInterval(timer);
      ro?.disconnect();
    };
  }, []);
'@
$effect = ($effect -replace "`r?`n", $nl)

Write-Host "CSS : inner scroll (max-height/overflow) hatana  -> $(if ($cssNeeded) { 'haan' } else { 'pehle se hata hua' })" -ForegroundColor Green
Write-Host "TSX : sticky-bottom effect lagana               -> $(if ($tsxDone) { 'pehle se laga hai' } else { 'haan' })" -ForegroundColor Green
if (-not $cssNeeded -and $tsxDone) { Write-Host "Kuch karna nahi." -ForegroundColor Green; exit 0 }
if ($DryRun) { Write-Host "`n[DRY RUN] Kuch change nahi kiya." -ForegroundColor Magenta; exit 0 }

$bk = Join-Path $logRoot ("change7-{0}" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Force -Path $bk | Out-Null
Copy-Item -LiteralPath $css -Destination (Join-Path $bk 'layout.css') -Force
Copy-Item -LiteralPath $tsx -Destination (Join-Path $bk 'QuotationForm.tsx') -Force

if ($cssNeeded) { Write-Text $css ([regex]::Replace($c.Text, $cssPat, '')) $c.Bom }
if (-not $tsxDone) {
  $new = [regex]::Replace($t.Text, $anchor, { param($m) $m.Value + $effect }, 1)
  Write-Text $tsx $new $t.Bom
}

Write-Host "`nDONE. Backup: $bk" -ForegroundColor Green
Write-Host "Ctrl+F5 karo (port 4000 build serve kare to frontend mein npm run build)." -ForegroundColor Cyan
Write-Host "Wapas karna ho: .\change7.ps1 -Undo"