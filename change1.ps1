# change6.ps1 - Loading text/spinner ki jagah page layout wala shimmer. FRONTEND ONLY.
# Code2 folder se:  powershell -ExecutionPolicy Bypass -File .\change6.ps1
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$src = Join-Path $root "frontend\src"
if (-not (Test-Path -LiteralPath (Join-Path $src "components\ui\v-skeleton-12-utils\skeleton.tsx"))) {
  Write-Host "STOP: Code2 folder se chalayen (Skeleton component nahi mila)." -ForegroundColor Red; exit 1
}
$utf8 = New-Object System.Text.UTF8Encoding($false)
$backup = Join-Path $root (".patch-backup\change6-" + (Get-Date -Format "yyyyMMdd-HHmmss"))

$component = @'
import React from "react";
import { useLocation } from "react-router-dom";
import { Skeleton } from "@/components/ui/v-skeleton-12-utils/skeleton";

const card = "rounded-xl border border-slate-200 bg-white";
const many = (n: number) => Array.from({ length: n }, (_, i) => i);

const ListLayout = () => (
  <>
    <div className="flex items-center justify-between gap-3">
      <Skeleton className="h-8 w-56" />
      <div className="flex gap-3">
        <Skeleton className="h-10 w-28 rounded-lg" />
        <Skeleton className="h-10 w-28 rounded-lg" />
      </div>
    </div>
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
      {many(5).map((i) => (
        <div key={i} className={`${card} space-y-3 p-4`}>
          <Skeleton className="h-3.5 w-20" />
          <Skeleton className="h-7 w-10" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
    </div>
    <div className="flex gap-3">
      <Skeleton className="h-11 flex-1 rounded-lg" />
      <Skeleton className="h-11 w-36 rounded-lg" />
    </div>
    <div className={`${card} divide-y divide-slate-100`}>
      {many(7).map((row) => (
        <div key={row} className="grid grid-cols-4 gap-6 px-5 py-4 md:grid-cols-7">
          {many(7).map((col) => (
            <Skeleton key={col} className={`h-4 ${col > 3 ? "hidden md:block" : ""}`} />
          ))}
        </div>
      ))}
    </div>
  </>
);

const Card = ({ fields }: { fields: number }) => (
  <div className={`${card} space-y-4 p-4`}>
    <Skeleton className="h-4 w-40" />
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {many(fields).map((i) => (
        <Skeleton key={i} className="h-11 w-full rounded-lg" />
      ))}
    </div>
  </div>
);

const FormLayout = () => (
  <>
    <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-4">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-10 w-40 rounded-lg" />
    </div>
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <Card fields={8} />
        <Card fields={4} />
      </div>
      <div className="space-y-6">
        <Card fields={6} />
        <Card fields={2} />
      </div>
    </div>
  </>
);

/** Loading placeholder that follows the layout of the current route. */
export const PageSkeleton: React.FC<{ standalone?: boolean }> = ({ standalone }) => {
  const { pathname } = useLocation();
  const isForm = /\/(create|add|new|edit|view|preview)(\/|$)|\/\d+(\/|$)/.test(pathname);
  const page = (
    <div className="w-full min-w-0 flex-1 space-y-5 self-start px-3 py-5 sm:px-6" role="status" aria-busy="true" aria-label="Page loading">
      {isForm ? <FormLayout /> : <ListLayout />}
    </div>
  );
  if (!standalone) return page;
  return (
    <div className="flex min-h-screen bg-slate-50">
      <div className="hidden w-16 shrink-0 bg-black md:block" />
      {page}
    </div>
  );
};
'@
[System.IO.File]::WriteAllText((Join-Path $src "components\ui\PageSkeleton.tsx"), $component, $utf8)

# Sirf full-page loading blocks: bara container jisme sirf spinner ya "Loading..." text ho
$block = '<div className="(?=[^"]*\bflex\b|[^"]*\bgrid\b)(?=[^"]*(?:min-h-|\bh-64\b|\bh-96\b|\bh-full\b|\bpy-(?:16|20|24|32)\b))[^"]*">(?:\s*<(?:div|Loader2) className="[^"]*animate-spin[^"]*"\s*/>|\s*<(?:p|span)[^<>]*>[^<>{}]*Loading[^<>{}]*</(?:p|span)>|\s*Loading[^<>{}]*)+\s*</div>'

$files = @(Get-ChildItem -Path (Join-Path $src "pages") -Recurse -Filter *.tsx) + @(Get-Item (Join-Path $src "App.tsx"))
$count = 0
foreach ($f in $files) {
  $text = [System.IO.File]::ReadAllText($f.FullName)
  if (-not [regex]::IsMatch($text, $block)) { continue }
  $tag = "<PageSkeleton />"
  if ($f.Name -eq "App.tsx") { $tag = "<PageSkeleton standalone />" }
  $new = [regex]::Replace($text, $block, $tag)
  if (-not $new.Contains("components/ui/PageSkeleton")) {
    $nl = "`n"; if ($text.Contains("`r`n")) { $nl = "`r`n" }
    $new = 'import { PageSkeleton } from "@/components/ui/PageSkeleton";' + $nl + $new
  }
  $rel = $f.FullName.Substring($root.Length + 1)
  $copy = Join-Path $backup $rel
  New-Item -ItemType Directory -Force -Path (Split-Path $copy) | Out-Null
  Copy-Item -LiteralPath $f.FullName -Destination $copy
  [System.IO.File]::WriteAllText($f.FullName, $new, $utf8)
  Write-Host "Updated: $rel" -ForegroundColor Green
  $count++
}
Write-Host "Done. $count file(s) badli. Backup: $backup"