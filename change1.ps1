# change5.ps1 - Contract Template: page ke layout jaisa shimmer (sirf frontend)
# Code2 folder se: powershell -ExecutionPolicy Bypass -File .\change5.ps1
$ErrorActionPreference = 'Stop'

$root = if (Test-Path (Join-Path $PSScriptRoot 'frontend/src')) { $PSScriptRoot } else { (Get-Location).Path }
$skelPath = Join-Path $root 'frontend/src/components/ui/PageSkeleton.tsx'
$pagePath = Join-Path $root 'frontend/src/pages/settings/ContractReviewTemplateBuilder.tsx'
if (-not (Test-Path $pagePath)) { throw "Template page nahi mila. Script ko Code2 folder mein rakh kar chalayein." }
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Lf([string]$s) { return $s.Replace("`r`n", "`n") }
function Swap([string]$text, [string]$old, [string]$new) {
  $old = Lf $old
  if (-not $text.Contains($old)) { throw "Code match nahi hua: $old" }
  return $text.Replace($old, (Lf $new))
}

$skel = Lf ([IO.File]::ReadAllText($skelPath, $utf8))
$page = Lf ([IO.File]::ReadAllText($pagePath, $utf8))
if ($skel.Contains('TemplateSkeleton')) { Write-Host "Pehle hi apply ho chuka hai."; return }

$skel = Swap $skel '/** Loading placeholder that follows the layout of the current route. */' @'
const TemplateSkeleton = () => (
  <div className="w-full min-w-0 flex-1 self-start bg-[#FAFBFC]" role="status" aria-busy="true" aria-label="Loading template">
    <div className="flex h-[45px] items-center justify-between gap-3 border-b border-[#EAEAEA] bg-white pl-[19px] pr-4">
      <Skeleton className="h-4 w-36" />
      <div className="flex gap-2">
        <Skeleton className="h-[27px] w-[89px] rounded-[9px]" />
        <Skeleton className="h-[27px] w-[27px] rounded-[9px]" />
      </div>
    </div>
    <div className="grid grid-cols-1 items-start gap-[18px] p-[18px] md:grid-cols-[250px_minmax(0,1fr)] xl:grid-cols-[330px_minmax(0,1fr)]">
      <div className="min-w-0 space-y-3">
        <div className="rounded-[11px] border border-[#E5E7EB] bg-white p-[7px]">
          <div className="mb-2 flex h-7 items-center justify-between px-[9px]">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-2.5 w-10" />
          </div>
          {many(6).map((i) => (
            <div key={i} className="flex min-h-[38px] items-center gap-2.5 px-[9px]">
              <Skeleton className="h-3.5 w-3.5" />
              <Skeleton className={`h-3 ${i % 2 ? "w-36" : "w-44"}`} />
              <Skeleton className="ml-auto h-4 w-4 rounded-full" />
            </div>
          ))}
        </div>
        <div className="space-y-3 rounded-[10px] border border-[#E5E7EB] bg-white p-3">
          <Skeleton className="h-2.5 w-24" />
          <div className="flex gap-2.5">
            <Skeleton className="h-[13px] w-[13px] shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-3/4" />
            </div>
          </div>
        </div>
      </div>
      <div className="min-w-0 overflow-hidden rounded-[12px] border border-[#E5E7EB] bg-white">
        <div className="flex min-h-[58px] items-center justify-between gap-3 border-b border-[#F0E5E6] bg-[#FFF2F3] px-[18px] py-3">
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3.5 w-56 max-w-full" />
            <Skeleton className="h-2.5 w-96 max-w-full" />
          </div>
          <Skeleton className="h-[27px] w-20 shrink-0 rounded-[9px]" />
        </div>
        <div className="p-[18px]">
          <div className="flex h-[70px] items-center justify-center rounded-[10px] border border-dashed border-[#D9D9D9]">
            <Skeleton className="h-3 w-80 max-w-[80%]" />
          </div>
        </div>
      </div>
    </div>
  </div>
);

/** Loading placeholder that follows the layout of the current route. */
'@

$skel = Swap $skel @'
  if (!standalone) return page;
'@ @'
  const content = pathname.includes("contract-review-template") ? <TemplateSkeleton /> : page;
  if (!standalone) return content;
'@
$skel = Swap $skel @'
      {page}
    </div>
'@ @'
      {content}
    </div>
'@

$page = Swap $page @'
  return (
    <DashboardLayout hideHeader>
'@ @'
  if (loading) {
    return (
      <DashboardLayout hideHeader>
        <PageSkeleton />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout hideHeader>
'@
$page = 'import { PageSkeleton } from "../../components/ui/PageSkeleton";' + "`n" + $page

[IO.File]::WriteAllText($skelPath, $skel, $utf8)
[IO.File]::WriteAllText($pagePath, $page, $utf8)
Write-Host "Done. Browser mein Ctrl+F5 karein." -ForegroundColor Cyan