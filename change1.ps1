# change43.ps1 - "BOM / Routing" button in the item inspector -> shiny-borders-button style, SAME red theme
#   1) NEW components/ui/shiny-borders-button.tsx : the given RealismButton (typed, accepts children + button props, small size),
#      colours changed from black/green to the app red (#a00000) - structure and hover effects are the same
#   2) QuotationCatalogItemInspector.tsx          : BOM / Routing button uses <RealismButton>
#   Project check: Tailwind 3.4 + TypeScript + components/ui folder already exist (no setup needed), "motion" not needed for this one.
#   FRONTEND ONLY - run from the repo root (Code2):  .\change43.ps1   (or -WhatIf)
# NOTE: pure ASCII file on purpose.
param([switch]$WhatIf)

$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding $false

# ------------------------------------------------------------------ Step 1: component
Write-Host "== Step 1: components/ui/shiny-borders-button.tsx ==" -ForegroundColor Cyan
$crel  = 'frontend/src/components/ui/shiny-borders-button.tsx'
$cpath = Join-Path $root $crel
$comp = @'
import * as React from "react";

import { cn } from "@/lib/utils";

export interface RealismButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Shortcut for plain text buttons (same prop as the original demo). */
  text?: React.ReactNode;
}

/**
 * Shiny-borders button: gradient border, soft glow behind, a coloured blob in the
 * bottom-left corner that grows on hover, inner glow layer.
 * Colours follow the app red theme (#a00000). Compact size by default.
 */
export const RealismButton = React.forwardRef<HTMLButtonElement, RealismButtonProps>(
  ({ text, children, className, type = "button", ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          "group relative isolate cursor-pointer rounded-[10px] border-none p-[1.5px] transition-all",
          "bg-[radial-gradient(circle_80px_at_80%_-10%,_#ffffff,_#4a0000)]",
          "disabled:cursor-not-allowed disabled:opacity-60",
          className,
        )}
        {...props}
      >
        {/* Glow behind button */}
        <div className="absolute right-0 top-0 -z-10 h-[60%] w-[65%] rounded-[120px] shadow-[0_0_16px_#ff6b6b40] transition-all duration-300 ease-out group-hover:shadow-[0_0_32px_#ff6b6b66]" />

        {/* Bottom-left blob */}
        <div className="absolute bottom-0 left-0 h-[50%] w-[36px] rounded-[12px] bg-[radial-gradient(circle_50px_at_0%_100%,_#ff5a5a,_#ff2d2d50,_transparent)] shadow-[-2px_8px_30px_#ff2d2d40] transition-all duration-300 ease-out group-hover:w-[70px] group-hover:shadow-[-4px_1px_36px_#ff2d2d60]" />

        {/* Inner content */}
        <div className="relative z-10 flex items-center justify-center gap-1.5 rounded-[8.5px] bg-[radial-gradient(circle_80px_at_80%_-50%,_#d14b4b,_#a00000_60%,_#7a0000)] px-3 py-1.5 text-xs font-semibold leading-4 text-white transition-all duration-300 group-hover:scale-[1.04]">
          {text}
          {children}

          {/* Inner glow layer */}
          <div className="absolute inset-0 z-[-1] rounded-[8.5px] bg-[radial-gradient(circle_60px_at_0%_100%,_#ffffff22,_#ff000011,_transparent)]" />
        </div>
      </button>
    );
  },
);
RealismButton.displayName = "RealismButton";

export default RealismButton;
'@
if (Test-Path -LiteralPath $cpath) {
    Write-Host "already exists   $crel" -ForegroundColor DarkGray
} elseif ($WhatIf) {
    Write-Host "[dry-run] would create $crel" -ForegroundColor Yellow
} else {
    [System.IO.File]::WriteAllText($cpath, ($comp -replace "`r`n", "`n"), $utf8)
    Write-Host "created  $crel" -ForegroundColor Green
}

# ------------------------------------------------------------------ Step 2: inspector TSX
Write-Host "== Step 2: QuotationCatalogItemInspector.tsx ==" -ForegroundColor Cyan
$rel  = 'frontend/src/components/quotations/QuotationCatalogItemInspector.tsx'
$path = Join-Path $root $rel
if (-not (Test-Path -LiteralPath $path)) { throw "File not found: $rel" }
$text = [System.IO.File]::ReadAllText($path, $utf8)
$eol  = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }
$work = $text.Replace("`r`n", "`n")

if ($work.Contains('<RealismButton')) {
    Write-Host "already applied  $rel" -ForegroundColor DarkGray
} else {
    $anchor = 'import { QuotationItemPriceBreakPanel } from "./QuotationItemPriceBreakPanel";'
    $i = $work.IndexOf($anchor)
    if ($i -lt 0) { throw "Import anchor not found in $rel" }
    $work = $work.Insert($i + $anchor.Length, "`n" + 'import { RealismButton } from "../ui/shiny-borders-button";')

    $pat = '(?s)<button\s+type="button"\s+className="q-insp-bom-btn".*?</button>'
    $m = [regex]::Match($work, $pat)
    if (-not $m.Success) { throw "BOM / Routing button not found in $rel" }
    $new = @'
<RealismButton
                  title="Quick BOM and routing for this item"
                  onClick={() => onOpenBomRouting?.()}
                >
                  <ExternalLink className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden />
                  <span>BOM / Routing</span>
                </RealismButton>
'@
    $work = $work.Remove($m.Index, $m.Length).Insert($m.Index, $new.TrimEnd("`n"))

    if ($WhatIf) { Write-Host "[dry-run] would edit $rel" -ForegroundColor Yellow }
    else {
        [System.IO.File]::WriteAllText($path, $work.Replace("`n", $eol), $utf8)
        Write-Host "edited   $rel" -ForegroundColor Green
    }
}

Write-Host "Done. Vite hot-reloads; if not: npm run dev" -ForegroundColor Cyan