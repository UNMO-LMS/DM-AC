# change1.ps1 - "Needs attention" cards ka naya design, 3D coin aur gradient khatam (sirf frontend)
# Code2 folder se:  powershell -ExecutionPolicy Bypass -File .\change1.ps1
$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$dir = Join-Path $root 'frontend/src/components/dashboard'
$page = Join-Path $root 'frontend/src/pages/dashboard/DashboardOverview.tsx'
if (-not (Test-Path $page)) { throw 'DashboardOverview.tsx nahi mila. Script Code2 folder mein rakh kar chalayein.' }

$card = @'
import type { ElementType, MouseEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";

export type AttentionItem = { value: number | string; label: string; sub: string; to: string; color: string; icon: ElementType };

type Props = { items: AttentionItem[]; onSelect: (item: AttentionItem, e: MouseEvent) => void };

/** Saaf white cards: hover par card ka rang neeche se upar bharta hai */
export function AttentionCards({ items, onSelect }: Props) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(({ value, label, sub, to, color, icon: Icon }, i) => (
        <Link
          key={label}
          to={to}
          onClick={(e) => onSelect(items[i], e)}
          className="group relative isolate block overflow-hidden rounded-2xl border border-gray-200 bg-white p-4 text-gray-900 no-underline transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:text-white hover:shadow-lg focus-visible:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900 motion-reduce:transition-none"
        >
          <span aria-hidden="true" className="absolute inset-y-0 left-0 -z-10 w-1" style={{ background: color }} />
          <span
            aria-hidden="true"
            className="absolute inset-0 -z-10 translate-y-full transition-transform duration-300 group-hover:translate-y-0 group-focus-visible:translate-y-0 motion-reduce:transition-none"
            style={{ background: color }}
          />
          <span className="flex items-center gap-3">
            <span
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gray-100 transition-colors group-hover:bg-white group-focus-visible:bg-white"
              style={{ color }}
            >
              <Icon size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{label}</span>
              <span className="block truncate text-xs opacity-60 group-hover:opacity-90">{sub}</span>
            </span>
            <ArrowUpRight
              size={18}
              className="shrink-0 opacity-40 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
            />
          </span>
          <span className="mt-4 block text-4xl font-bold leading-none tracking-tight tabular-nums">
            {(Number(value) || 0).toLocaleString("en-GB")}
          </span>
        </Link>
      ))}
    </div>
  );
}
'@

$new = @'
          <AttentionCards
            items={pendingPills}
            onSelect={(p, e) => {
              if (p.label === "Low Stock Alert" && lowStockItems.length) {
                e.preventDefault();
                setShowLowStockModal(true);
              }
            }}
          />
        </section>
'@

$p = [IO.File]::ReadAllText($page, $utf8).Replace("`r`n", "`n")
if ($p.Contains('AttentionCards')) { Write-Host 'skip: change pehle se applied hai.' -ForegroundColor Yellow; return }

$grid = [regex]'(?s)[ \t]*<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 overflow-hidden rounded-2xl bg-white">.*?</section>'
if ($grid.Matches($p).Count -ne 1) { throw 'Cards wala code nahi mila (koi file change nahi hui).' }
$block = $new.Replace("`r`n", "`n")
$p = $grid.Replace($p, [Text.RegularExpressions.MatchEvaluator] { param($m) $block })

# purane imports aur GRADIENTS hatao
$p = [regex]::Replace($p, '(?m)^import \{ (Coin3D|GradientBg|motion) \} from "[^"]+";\n', '')
$p = [regex]::Replace($p, '(?s)const GRADIENTS = \[.*?\n\];\n\n?', '')
$first = 'import React, { useEffect, useMemo, useState } from "react";'
if (-not $p.Contains($first)) { throw 'React import nahi mila (koi file change nahi hui).' }
$p = $p.Replace($first, "$first`nimport { AttentionCards } from `"../../components/dashboard/AttentionCards`";")

[IO.File]::WriteAllText((Join-Path $dir 'AttentionCards.tsx'), $card.Replace("`r`n", "`n") + "`n", $utf8)
[IO.File]::WriteAllText($page, $p, $utf8)
foreach ($old in 'Coin3D.tsx', 'coin3d.css', 'coinScene.ts', 'GradientBg.tsx', 'gradientBg.css') {
    $f = Join-Path $dir $old
    if (Test-Path $f) { Remove-Item $f; Write-Host "removed: $old" }
}
Write-Host 'Ho gaya. Dashboard refresh karein.' -ForegroundColor Green