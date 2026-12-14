# change7.ps1 - Create Sales Order sticky columns:
#  (1) stick hone par bilkul na hile (top integer px, sirf tab likhna jab value badle, 1s wala dobara-likhna band)
#  (2) Associated Records (right) aur Associated Jobs (left) ke neeche same jagah (GAP, default 24px)
# SIRF FRONTEND. change6.ps1 pehle apply hona zaroori hai.
# Run (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change7.ps1

$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$utf8 = New-Object Text.UTF8Encoding($false)
$formFile = Join-Path $root 'frontend\src\pages\salesOrders\SalesOrderForm.tsx'
if (-not (Test-Path -LiteralPath $formFile)) { Write-Host "File nahi mili: $formFile" -ForegroundColor Red; exit 1 }

$form = [IO.File]::ReadAllText($formFile, $utf8)
if ($form.Contains('change7:')) { Write-Host "change7 pehle se apply hai." -ForegroundColor Yellow; exit 0 }
if (-not $form.Contains('// change6:')) { Write-Host "Pehle change6.ps1 chalayen." -ForegroundColor Red; exit 1 }
$nl = if ($form.Contains("`r`n")) { "`r`n" } else { "`n" }

$start = $form.IndexOf('  // change6:', [StringComparison]::Ordinal)
$endMarker = '  }, []);'
$endIdx = $form.IndexOf($endMarker, $start, [StringComparison]::Ordinal)
if ($start -lt 0 -or $endIdx -lt 0 -or ($endIdx - $start) -gt 3000) {
  Write-Host "change6 ka effect block nahi mila. Koi file change nahi hui." -ForegroundColor Red
  exit 1
}
$endIdx += $endMarker.Length

$effect = @'
  // change7: sticky columns - no jitter + left/right ke neeche same gap
  useEffect(() => {
    const GAP = 24; // Associated Jobs / Associated Records ke neeche jagah (px) - yahan se badlo
    const TOP = 92; // header ke neeche
    const observed = new Set<HTMLElement>();
    const apply = () => {
      const wide = window.innerWidth >= 1024;
      observed.forEach((el) => {
        if (!el.isConnected) {
          observed.delete(el);
          return;
        }
        const pad = wide ? GAP + "px" : "";
        if (el.style.paddingBottom !== pad) el.style.paddingBottom = pad;
        if (!wide) {
          if (el.style.top) el.style.top = "";
          return;
        }
        const h = el.offsetHeight;
        if (!h) return;
        const z = Math.round((el.getBoundingClientRect().height / h || 1) * 1000) / 1000;
        const top = Math.round(Math.min(TOP, window.innerHeight / z - h)) + "px";
        if (el.style.top !== top) el.style.top = top;
      });
    };
    const ro = new ResizeObserver(apply);
    const attach = () => {
      let added = false;
      document
        .querySelectorAll<HTMLElement>("#quotation-form .q-left-col, #quotation-form .q-quotation-right-rail")
        .forEach((el) => {
          if (observed.has(el)) return;
          observed.add(el);
          ro.observe(el);
          added = true;
        });
      if (added) apply();
    };
    attach();
    window.addEventListener("resize", apply);
    const timer = window.setInterval(attach, 1000);
    return () => {
      window.removeEventListener("resize", apply);
      window.clearInterval(timer);
      ro.disconnect();
    };
  }, []);
'@.TrimEnd()
$effect = $effect -replace "`r?`n", $nl

$form = $form.Substring(0, $start) + $effect + $form.Substring($endIdx)
Write-Host "sticky effect replace: done" -ForegroundColor Green

Copy-Item -LiteralPath $formFile -Destination "$formFile.bak-change7" -Force
[IO.File]::WriteAllText($formFile, $form, $utf8)
Write-Host ""
Write-Host "change7 apply ho gaya. Frontend dev server restart/refresh karo." -ForegroundColor Cyan
Write-Host "Backup: SalesOrderForm.tsx.bak-change7" -ForegroundColor DarkGray