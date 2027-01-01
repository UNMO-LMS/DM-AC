# change3.ps1 - Card/tab click par shimmer sirf table par (sirf frontend)
# change2.ps1 ke baad, Code2 folder se: powershell -ExecutionPolicy Bypass -File .\change3.ps1
$ErrorActionPreference = 'Stop'

$root = if (Test-Path (Join-Path $PSScriptRoot 'frontend/src')) { $PSScriptRoot } else { (Get-Location).Path }
$pagePath = Join-Path $root 'frontend/src/pages/purchasePlanning/PurchasePlanning.tsx'
$skelPath = Join-Path $root 'frontend/src/components/purchase-planning/PlanningSkeleton.tsx'
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Lf([string]$s) { return $s.Replace("`r`n", "`n") }
function Swap([string]$text, [string]$old, [string]$new) {
  $old = Lf $old
  if (-not $text.Contains($old)) { throw "Code match nahi hua (pehle change2.ps1 chalayein): $old" }
  return $text.Replace($old, (Lf $new))
}

$page = Lf ([IO.File]::ReadAllText($pagePath, $utf8))
$skel = Lf ([IO.File]::ReadAllText($skelPath, $utf8))
if ($page.Contains('tabs={false}')) { Write-Host "Pehle hi apply ho chuka hai."; return }

# Cards hamesha screen par rahein
$page = Swap $page @'
        {(loading && demandLines.length === 0) || switching ? <PlanningKpiSkeleton /> : null}
        {loading && demandLines.length === 0 ? null : (
          <div className={switching ? "hidden" : undefined}>
            <PlanningKpiCards cards={kpiCards} lines={demandLines} activeId={filter} onSelect={selectFilter} />
          </div>
        )}
'@ @'
        {loading && demandLines.length === 0 ? (
          <PlanningKpiSkeleton />
        ) : (
          <PlanningKpiCards cards={kpiCards} lines={demandLines} activeId={filter} onSelect={selectFilter} />
        )}
'@

# Tabs bhi rahein, shimmer sirf table ki jagah
$page = Swap $page @'
            {switching ? <PlanningTableSkeleton /> : null}
            <div className={switching ? "hidden" : "space-y-3"}>

'@ ''
$page = Swap $page @'
            <div className="items-fp pp-fp">
'@ @'
            {switching ? <PlanningTableSkeleton tabs={false} /> : null}
            <div className={switching ? "hidden" : "space-y-3"}>
            <div className="items-fp pp-fp">
'@

$skel = Swap $skel 'export function PlanningTableSkeleton() {' 'export function PlanningTableSkeleton({ tabs = true }: { tabs?: boolean }) {'
$skel = Swap $skel '<div className="flex w-fit max-w-full gap-1 overflow-hidden rounded-xl bg-[#EEEEF1] p-1">' '<div className={`${tabs ? "flex" : "hidden"} w-fit max-w-full gap-1 overflow-hidden rounded-xl bg-[#EEEEF1] p-1`}>'

[IO.File]::WriteAllText($pagePath, $page, $utf8)
[IO.File]::WriteAllText($skelPath, $skel, $utf8)
Write-Host "Done. Browser mein Ctrl+F5 karein." -ForegroundColor Cyan