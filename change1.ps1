# change1 - Item page: reload/loading par current tab ke layout jaisa shimmer (sirf frontend)
# Usage (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change1.ps1
param([switch]$NoBuild)
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { $root = $PSScriptRoot }
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { throw 'frontend\src nahi mila. Script Code2 folder se chalayein.' }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$files = @{}
$missing = New-Object System.Collections.ArrayList

# Pehle sab edits memory mein; koi ek bhi na mile to kuch bhi save nahi hoga.
function Swap([string]$rel, [string]$old, [string]$new) {
  # Script ASCII hai; long dash yahan banta hai taake Windows encoding kharab na kare.
  $old = $old.Replace('{EMDASH}', [string][char]0x2014); $new = $new.Replace('{EMDASH}', [string][char]0x2014)
  $old = $old.Replace('{ELLIPSIS}', [string][char]0x2026); $new = $new.Replace('{ELLIPSIS}', [string][char]0x2026)
  $old = $old.Replace('{ELLIPSIS}', [string][char]0x2026); $new = $new.Replace('{ELLIPSIS}', [string][char]0x2026)
  if (-not $script:files.ContainsKey($rel)) {
    $path = Join-Path $root $rel
    if (-not (Test-Path $path)) { [void]$script:missing.Add("$rel : file nahi mili"); return }
    $raw = [IO.File]::ReadAllText($path, $utf8)
    $script:files[$rel] = @{ path = $path; crlf = $raw.Contains("`r`n"); text = $raw.Replace("`r`n", "`n"); changed = $false }
  }
  $f = $script:files[$rel]
  $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
  if ($f.text.Contains($new)) { return }   # pehle se applied
  if (-not $f.text.Contains($old)) { [void]$script:missing.Add("$rel : " + $old.Split("`n")[0].Trim()); return }
  $f.text = $f.text.Replace($old, $new); $f.changed = $true
}





# Step 1
$old = @'
import { ItemPageSkeleton } from "../../components/ui/inventory-reveal";

'@
$new = @'
import { ItemDetailSkeleton } from "../../components/items/detail/ItemTabSkeleton";

'@
Swap 'frontend\src\pages\items\ItemDetail.tsx' $old $new

# Step 2
$old = @'
<ItemPageSkeleton />
'@
$new = @'
<ItemDetailSkeleton tab={tabParam} />
'@
Swap 'frontend\src\pages\items\ItemDetail.tsx' $old $new

# Step 3
$old = @'
import React, { Fragment, useEffect, useState, useCallback } from "react";

'@
$new = @'
import React, { Fragment, useEffect, useState, useCallback } from "react";
import { ItemTabSkeleton } from "./ItemTabSkeleton";

'@
Swap 'frontend\src\components\items\detail\ItemDetailBomTab.tsx' $old $new

# Step 4
$old = @'
return <div className="p-8 flex justify-center"><Loader2 className="w-8 h-8 animate-spin text-gray-400" /></div>;
'@
$new = @'
return <ItemTabSkeleton tab="bom" />;
'@
Swap 'frontend\src\components\items\detail\ItemDetailBomTab.tsx' $old $new

# Step 5
$old = @'
import React, { useEffect, useMemo, useState, useRef } from "react";

'@
$new = @'
import React, { useEffect, useMemo, useState, useRef } from "react";
import { ItemTabSkeleton } from "./ItemTabSkeleton";

'@
Swap 'frontend\src\components\items\detail\ItemDetailRoutingTab.tsx' $old $new

# Step 6
$old = @'
return <div className="p-8 flex justify-center"><Loader2 className="w-8 h-8 animate-spin text-gray-400" /></div>;
'@
$new = @'
return <ItemTabSkeleton tab="routing" />;
'@
Swap 'frontend\src\components\items\detail\ItemDetailRoutingTab.tsx' $old $new

# Step 7
$old = @'
import React, { useEffect, useState } from "react";

'@
$new = @'
import React, { useEffect, useState } from "react";
import { ItemTabSkeleton } from "./ItemTabSkeleton";

'@
Swap 'frontend\src\components\items\detail\ItemDetailVendorsTab.tsx' $old $new

# Step 8
$old = @'
return <div className="p-8 flex justify-center"><Loader2 className="w-8 h-8 animate-spin text-gray-400" /></div>;
'@
$new = @'
return <ItemTabSkeleton tab="vendors" />;
'@
Swap 'frontend\src\components\items\detail\ItemDetailVendorsTab.tsx' $old $new

# Step 9
$old = @'
import React, { useEffect, useMemo, useState } from "react";

'@
$new = @'
import React, { useEffect, useMemo, useState } from "react";
import { ItemTabSkeleton } from "./ItemTabSkeleton";

'@
Swap 'frontend\src\components\items\detail\ItemDetailQuotationsTab.tsx' $old $new

# Step 10
$old = @'
      <div className="p-8 flex justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
      </div>
'@
$new = @'
      <ItemTabSkeleton tab="quotations" />
'@
Swap 'frontend\src\components\items\detail\ItemDetailQuotationsTab.tsx' $old $new

# Step 11
$old = @'
import React, { useEffect, useMemo, useState } from "react";

'@
$new = @'
import React, { useEffect, useMemo, useState } from "react";
import { SkeletonRows } from "./ItemTabSkeleton";

'@
Swap 'frontend\src\components\items\detail\ItemDetailProductionLotsTab.tsx' $old $new

# Step 12
$old = @'
          <div className="flex justify-center p-12">
            <Loader2 className="h-8 w-8 animate-spin text-[#A00000]" />
          </div>
'@
$new = @'
          <SkeletonRows cols={7} />
'@
Swap 'frontend\src\components\items\detail\ItemDetailProductionLotsTab.tsx' $old $new

# Step 13
$old = @'
import React, { useEffect, useRef, useState } from "react";

'@
$new = @'
import React, { useEffect, useRef, useState } from "react";
import { ItemTabSkeleton } from "./ItemTabSkeleton";

'@
Swap 'frontend\src\components\items\detail\ItemDetailCadTab.tsx' $old $new

# Step 14
$old = @'
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <Loader2 className="w-8 h-8 text-[#BF0B1B] animate-spin" />
        <span className="text-sm text-gray-500">Loading 3D models{ELLIPSIS}</span>
      </div>
'@
$new = @'
      <ItemTabSkeleton tab="cadmodel" />
'@
Swap 'frontend\src\components\items\detail\ItemDetailCadTab.tsx' $old $new

# Step 15
$old = @'
import React, { useEffect, useMemo, useState } from "react";

'@
$new = @'
import React, { useEffect, useMemo, useState } from "react";
import { ItemTabSkeleton } from "./ItemTabSkeleton";

'@
Swap 'frontend\src\components\items\detail\ItemDetailTabs.tsx' $old $new

# Step 16
$old = @'
  if (loading) return <Loading />;

  return (
    <div className="flex flex-col gap-6">
'@
$new = @'
  if (loading) return <Loading tab="certifications" />;

  return (
    <div className="flex flex-col gap-6">
'@
Swap 'frontend\src\components\items\detail\ItemDetailTabs.tsx' $old $new

# Step 17
$old = @'
const Loading = () => (
  <div className="flex flex-col items-center justify-center py-20 gap-3">
    <Loader2 className="w-8 h-8 text-[#BF0B1B] animate-spin" />
    <span className="text-sm text-gray-500">Loading{ELLIPSIS}</span>
  </div>
);
'@
$new = @'
const Loading = ({ tab = "sales" }: { tab?: string }) => <ItemTabSkeleton tab={tab} />;
'@
Swap 'frontend\src\components\items\detail\ItemDetailTabs.tsx' $old $new

# Step 18
$old = @'
import { Loader2, Plus, Trash2, Edit2, Save, X } from "lucide-react";
'@
$new = @'
import { Plus, Trash2, Edit2, Save, X } from "lucide-react";
'@
Swap 'frontend\src\components\items\detail\ItemDetailVendorsTab.tsx' $old $new

# Step 19
$old = @'
import { Loader2, Download, Filter, Search, ChevronDown } from "lucide-react";
'@
$new = @'
import { Download, Filter, Search, ChevronDown } from "lucide-react";
'@
Swap 'frontend\src\components\items\detail\ItemDetailQuotationsTab.tsx' $old $new

# Step 20
$old = @'
import { ChevronDown, ChevronRight, Factory, Loader2 } from "lucide-react";
'@
$new = @'
import { ChevronDown, ChevronRight, Factory } from "lucide-react";
'@
Swap 'frontend\src\components\items\detail\ItemDetailProductionLotsTab.tsx' $old $new

# Step 21
$old = @'
import { Loader2, Plus } from "lucide-react";
'@
$new = @'
import { Plus } from "lucide-react";
'@
Swap 'frontend\src\components\items\detail\ItemDetailCadTab.tsx' $old $new

# Step 22
$old = @'
import { Loader2, FileText, Download, Filter, Search, ChevronDown } from "lucide-react";
'@
$new = @'
import { FileText, Download, Filter, Search, ChevronDown } from "lucide-react";
'@
Swap 'frontend\src\components\items\detail\ItemDetailTabs.tsx' $old $new

if (-not (Test-Path (Join-Path $root 'frontend\src\styles\bom-table.css'))) { [void]$missing.Add('bom-table.css nahi mili: pehle BOM table wala change chalayein') }
if ($missing.Count -gt 0) {
  Write-Host 'Kuch bhi save nahi hua. Ye code match nahi hua:' -ForegroundColor Red
  $missing | ForEach-Object { Write-Host "  - $_" -ForegroundColor Yellow }
  exit 1
}

$component = @'
import "../../../styles/bom-table.css";
import { InventorySkeleton } from "../../ui/inventory-reveal";
import { Skeleton as S } from "../../ui/v-skeleton-8-utils/skeleton";

// Har tab ka shimmer usi tab ke layout jaisa (cards, header, table, pagination).
const card = "overflow-hidden rounded-[10px] border border-[#CBD5E1] bg-white";
const list = (n: number) => Array.from({ length: n }, (_, i) => i);

function Head({ action = "w-36" }: { action?: string }) {
  return (
    <div className="flex min-h-[57px] items-center justify-between gap-3 border-b border-[rgba(160,0,0,0.12)] bg-[linear-gradient(90deg,rgba(160,0,0,0.09)_0%,rgba(160,0,0,0.03)_100%)] px-3.5 py-2.5">
      <div className="flex items-center gap-3">
        <S className="size-8 rounded-full" />
        <div className="space-y-1.5">
          <S className="h-4 w-36" />
          <S className="h-3 w-56 max-w-[40vw]" />
        </div>
      </div>
      {action ? <S className={`h-9 ${action}`} /> : null}
    </div>
  );
}

export function SkeletonRows({ cols = 6, rows = 5 }: { cols?: number; rows?: number }) {
  return (
    <div aria-hidden>
      {list(rows + 1).map((r) => (
        <div key={r} className={`grid gap-3 border-b border-slate-100 px-4 ${r ? "py-3.5" : "bg-slate-50 py-3"}`} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {list(cols).map((c) => (
            <S key={c} className={r ? "h-4" : "h-3 w-2/3"} />
          ))}
        </div>
      ))}
    </div>
  );
}

function Pager() {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] px-4 py-3">
      <S className="h-8 w-64 max-w-[50%]" />
      <S className="h-8 w-40" />
    </div>
  );
}

function TableCard({ cols }: { cols: number }) {
  return (
    <div className={card}>
      <Head />
      <SkeletonRows cols={cols} />
      <Pager />
    </div>
  );
}

function Cards({ count, className }: { count: number; className: string }) {
  return (
    <div className={`grid gap-3 ${className}`}>
      {list(count).map((i) => (
        <div key={i} className={`${card} space-y-3 p-4`}>
          <S className="h-3 w-24" />
          <S className="h-7 w-20" />
        </div>
      ))}
    </div>
  );
}

function Bom() {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* Suggestion: whole BOM (band) */}
      <div className={`${card} flex min-h-[57px] items-center gap-2 bg-[#FDF2F2] px-3.5`}>
        <S className="size-4" />
        <S className="h-4 w-52" />
      </div>
      {/* BOM Components */}
      <div className={card}>
        <Head action="w-40" />
      </div>
      {/* BOM Items */}
      <div className={card}>
        <Head action="w-72 max-w-[40%]" />
        <div className="overflow-x-auto p-3.5 sm:p-4">
          <div className="bom-grid min-w-[1040px] overflow-hidden rounded-[10px] border border-[#CBD5E1]">
            <div className="bom-head">
              {list(15).map((c) => (
                <div key={c}>{c < 14 ? <S className="h-3 w-3/4" /> : null}</div>
              ))}
            </div>
            {list(6).map((r) => (
              <div key={r} className="bom-row">
                {list(15).map((c) => (
                  <div key={c}>
                    {c === 1 ? (
                      <>
                        <S className="size-8 shrink-0 rounded-full" />
                        <span className="grid flex-1 gap-1.5">
                          <S className="h-3 w-4/5" />
                          <S className="h-2.5 w-1/2" />
                        </span>
                      </>
                    ) : c === 14 ? (
                      <>
                        <S className="size-6" />
                        <S className="size-6" />
                        <S className="size-6" />
                      </>
                    ) : (
                      <S className={c === 2 || c === 12 ? "h-5 w-4/5 rounded-full" : "h-3 w-3/4"} />
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
        <Pager />
        <div className="border-t border-[#E2E8F0] px-4 py-3">
          <S className="h-5 w-72 max-w-full" />
        </div>
      </div>
      {/* Internal notes */}
      <div className={card}>
        <Head action="w-20" />
        <div className="p-4">
          <S className="h-[140px]" />
        </div>
      </div>
    </div>
  );
}

function Details() {
  return (
    <div className="flex flex-col gap-6">
      <div className={card}>
        <Head />
        <div className="flex flex-col gap-8 p-6 lg:flex-row">
          <S className="size-48 shrink-0 rounded-xl" />
          <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-3">
            {list(9).map((i) => (
              <div key={i} className="space-y-2">
                <S className="h-3 w-24" />
                <S className="h-10" />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className={card}>
        <Head action="" />
        <div className="space-y-3 p-6">
          <S className="h-10" />
          <S className="h-24" />
        </div>
      </div>
    </div>
  );
}

function Routing() {
  return (
    <div className="flex flex-col gap-6">
      <Cards count={5} className="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" />
      <div className="flex justify-between gap-3">
        <S className="h-10 w-72 max-w-[60%]" />
        <S className="h-10 w-40 rounded-full" />
      </div>
      <div className="flex flex-col gap-6 lg:flex-row">
        <div className="space-y-3 lg:w-80">
          {list(5).map((i) => (
            <S key={i} className="h-12" />
          ))}
        </div>
        <div className="flex-1 space-y-4">
          {list(3).map((i) => (
            <S key={i} className="h-36 rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}

function body(tab: string) {
  switch (tab) {
    case "bom":
      return <Bom />;
    case "inventory":
      return <InventorySkeleton />;
    case "production":
      return (
        <div className="space-y-4">
          <Cards count={4} className="grid-cols-2 lg:grid-cols-4" />
          <TableCard cols={7} />
        </div>
      );
    case "routing":
      return <Routing />;
    case "sales":
    case "purchasing":
      return <TableCard cols={9} />;
    case "quotations":
      return <TableCard cols={6} />;
    case "vendors":
      return <TableCard cols={5} />;
    case "certifications":
      return (
        <div className="flex flex-col gap-4">
          <S className="h-7 w-48" />
          {list(4).map((i) => (
            <S key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      );
    case "cadmodel":
      return (
        <div className="flex flex-col gap-4">
          <div className="flex justify-between">
            <S className="h-7 w-40" />
            <S className="h-9 w-32" />
          </div>
          <S className="h-[420px] rounded-xl" />
        </div>
      );
    default:
      return <Details />;
  }
}

export function ItemTabSkeleton({ tab }: { tab: string }) {
  return (
    <div className="min-w-0" role="status" aria-label="Loading">
      {body(tab)}
    </div>
  );
}

// Page reload: breadcrumb, tabs aur current tab ka layout.
export function ItemDetailSkeleton({ tab }: { tab: string }) {
  const plain = tab === "bom" || tab === "details" || tab === "production";
  return (
    <div className="min-h-full bg-[#f8f9fa]">
      <div className="flex items-center justify-between px-4 py-4 sm:px-6">
        <S className="h-5 w-72 max-w-[60%]" />
        <S className="h-10 w-32 rounded-lg" />
      </div>
      <div className="flex gap-6 overflow-hidden px-4 pb-5 sm:px-6">
        {list(9).map((i) => (
          <S key={i} className="h-5 w-20 shrink-0" />
        ))}
      </div>
      <div className="px-4 pb-6 sm:px-6">
        <div className={plain ? "" : "rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6"}>
          <ItemTabSkeleton tab={tab} />
        </div>
      </div>
    </div>
  );
}

'@
$componentPath = Join-Path $root 'frontend\src\components\items\detail\ItemTabSkeleton.tsx'
[IO.File]::WriteAllText($componentPath, $component.Replace("`r`n", "`n"), $utf8)
Write-Host 'updated: frontend\src\components\items\detail\ItemTabSkeleton.tsx' -ForegroundColor Green

foreach ($rel in $files.Keys) {
  $f = $files[$rel]
  if (-not $f.changed) { Write-Host "skip (pehle se applied): $rel"; continue }
  $text = $f.text
  if ($f.crlf) { $text = $text.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText($f.path, $text, $utf8)
  Write-Host "updated: $rel" -ForegroundColor Green
}

# localhost:4000 frontend\dist serve karta hai, is liye build zaroori hai.
if (-not $NoBuild) {
  Write-Host 'Frontend build ho raha hai...' -ForegroundColor Cyan
  Push-Location (Join-Path $root 'frontend')
  try {
    # tsc -b repo ke 3 purane type errors par rukta hai, is liye seedha vite build.
    npx vite build
    if ($LASTEXITCODE -ne 0) { throw 'Build fail hua. Upar wala error bhejein.' }
  } finally { Pop-Location }
}
Write-Host 'Done. Browser mein Ctrl+F5 dabayein.' -ForegroundColor Green