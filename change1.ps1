# change1.ps1 (fixed) - Add Catalogue Item dropdown: SELL tag colour (green -> amber) and the pound
#   symbol replaced by the animated Heroicons "currency pound" icon (flips on row hover).
#   FRONTEND ONLY - run from the repo root (Code2):
#     .\change1.ps1            -> applies changes
#     .\change1.ps1 -WhatIf    -> only shows what would change
param([switch]$WhatIf)

$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root "backend")) -or -not (Test-Path (Join-Path $root "frontend"))) {
    throw "Run this from the repo root (Code2) - backend and frontend folders not found in $root"
}
$utf8 = New-Object System.Text.UTF8Encoding $false

function Edit-File([string]$rel, [string]$old, [string]$new) {
    $path = Join-Path $root $rel
    if (-not (Test-Path -LiteralPath $path)) { throw "File not found: $rel" }
    $text = [System.IO.File]::ReadAllText($path, $utf8)
    $eol = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }
    # script file stays pure ASCII (PowerShell 5.1 reads BOM-less .ps1 as ANSI), so non-ASCII chars come in as placeholders
    $ell = [string][char]0x2026
    $gbp = [string][char]0x00A3
    $o = ($old -replace "`r`n", "`n").Replace("{{ELL}}", $ell).Replace("{{GBP}}", $gbp).Replace("`n", $eol)
    $n = ($new -replace "`r`n", "`n").Replace("{{ELL}}", $ell).Replace("{{GBP}}", $gbp).Replace("`n", $eol)
    if ($text.Contains($n)) { Write-Host "already applied  $rel" -ForegroundColor DarkGray; return }
    $idx = $text.IndexOf($o)
    if ($idx -lt 0) { throw "Anchor not found in $rel (file changed?). First 70 chars: $($o.Substring(0, [Math]::Min(70, $o.Length)))" }
    if ($text.IndexOf($o, $idx + 1) -ge 0) { throw "Anchor not unique in $rel" }
    if ($WhatIf) { Write-Host "[dry-run] would edit $rel" -ForegroundColor Yellow; return }
    [System.IO.File]::WriteAllText($path, $text.Remove($idx, $o.Length).Insert($idx, $n), $utf8)
    Write-Host "edited   $rel" -ForegroundColor Green
}

function New-File([string]$rel, [string]$content) {
    $path = Join-Path $root $rel
    if ($WhatIf) { Write-Host "[dry-run] would write $rel" -ForegroundColor Yellow; return }
    $dir = Split-Path $path -Parent
    if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    [System.IO.File]::WriteAllText($path, $content, $utf8)
    Write-Host "wrote    $rel" -ForegroundColor Green
}

Write-Host "== Step 1: New component - CurrencyPoundIcon (animated) ==" -ForegroundColor Cyan
New-File 'frontend/src/components/ui/CurrencyPoundIcon.tsx' @'
// currency pound - from Heroicons Animated (https://heroicons-animated.com)
// Author: Aniket Pawar (@aniket-508)
// License: MIT. Source: https://github.com/Aniket-508/heroicons-animated
// Requires: motion, a `cn` helper at @/lib/utils (clsx + tailwind-merge)
import type { Variants } from "motion/react";
import { motion, useAnimation } from "motion/react";
import type { HTMLAttributes } from "react";
import { forwardRef, useCallback, useImperativeHandle, useRef } from "react";
import { cn } from "@/lib/utils";

export interface CurrencyPoundIconHandle {
  startAnimation: () => void;
  stopAnimation: () => void;
}

interface CurrencyPoundIconProps extends HTMLAttributes<HTMLDivElement> {
  size?: number;
}

const ROTATE_VARIANTS: Variants = {
  normal: {
    scaleX: 1,
  },
  animate: {
    scaleX: [1, -1, 1],
    transition: {
      duration: 0.6,
      ease: "easeInOut",
    },
  },
};

const CurrencyPoundIcon = forwardRef<
  CurrencyPoundIconHandle,
  CurrencyPoundIconProps
>(({ onMouseEnter, onMouseLeave, className, size = 28, ...props }, ref) => {
  const controls = useAnimation();
  const isControlledRef = useRef(false);

  useImperativeHandle(ref, () => {
    isControlledRef.current = true;

    return {
      startAnimation: () => controls.start("animate"),
      stopAnimation: () => controls.start("normal"),
    };
  });

  const handleMouseEnter = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (isControlledRef.current) {
        onMouseEnter?.(e);
      } else {
        controls.start("animate");
      }
    },
    [controls, onMouseEnter]
  );

  const handleMouseLeave = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (isControlledRef.current) {
        onMouseLeave?.(e);
      } else {
        controls.start("normal");
      }
    },
    [controls, onMouseLeave]
  );

  return (
    <div
      className={cn(className)}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      {...props}
    >
      <motion.svg
        animate={controls}
        fill="none"
        height={size}
        initial="normal"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.5"
        style={{ originX: "50%", originY: "50%" }}
        variants={ROTATE_VARIANTS}
        viewBox="0 0 24 24"
        width={size}
        xmlns="http://www.w3.org/2000/svg"
      >
        <path d="M14.1213 7.62877C12.9497 6.45719 11.0503 6.45719 9.87868 7.62877C9.37424 8.13321 9.08699 8.7726 9.01694 9.43073C8.9944 9.64251 9.01512 9.85582 9.04524 10.0667L9.5512 13.6084C9.68065 14.5146 9.5307 15.4386 9.12135 16.2573L9 16.5L10.5385 15.9872C11.0003 15.8332 11.4997 15.8332 11.9615 15.9872L12.6158 16.2053C13.182 16.394 13.7999 16.3501 14.3336 16.0832L15 15.75M8.25 12H12M21 12C21 16.9706 16.9706 21 12 21C7.02944 21 3 16.9706 3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12Z" />
      </motion.svg>
    </div>
  );
});

CurrencyPoundIcon.displayName = "CurrencyPoundIcon";

export { CurrencyPoundIcon };
'@

Write-Host "== Step 2: Result row - pound icon replaces the symbol ==" -ForegroundColor Cyan
Edit-File 'frontend/src/components/quotations/CatalogSearchResultRow.tsx' @'
import { useContext, useEffect, useState } from "react";
import { ImageIcon } from "../ui/ImageIcon";
'@ @'
import { useContext, useEffect, useRef, useState } from "react";
import { ImageIcon } from "../ui/ImageIcon";
import { CurrencyPoundIcon, type CurrencyPoundIconHandle } from "../ui/CurrencyPoundIcon";
'@
Edit-File 'frontend/src/components/quotations/CatalogSearchResultRow.tsx' @'
  const selectOpen = useContext(AnimatedSelectOpenContext);
'@ @'
  const selectOpen = useContext(AnimatedSelectOpenContext);
  const poundRef = useRef<CurrencyPoundIconHandle>(null);
'@
Edit-File 'frontend/src/components/quotations/CatalogSearchResultRow.tsx' @'
    <div className="q-catalog-search-option__row">
'@ @'
    <div
      className="q-catalog-search-option__row"
      onMouseEnter={() => poundRef.current?.startAnimation()}
    >
'@
Edit-File 'frontend/src/components/quotations/CatalogSearchResultRow.tsx' @'
            {loadingCost && price == null
              ? "{{ELL}}"
              : `${getCurrencySymbol(currencyCode)}${Number(price || 0).toFixed(2)}`}
'@ @'
            {loadingCost && price == null ? (
              "{{ELL}}"
            ) : (
              <>
                {getCurrencySymbol(currencyCode) === "{{GBP}}" ? (
                  <CurrencyPoundIcon
                    ref={poundRef}
                    size={16}
                    className="q-catalog-search-option__currency"
                    onMouseEnter={() => poundRef.current?.startAnimation()}
                  />
                ) : (
                  getCurrencySymbol(currencyCode)
                )}
                {Number(price || 0).toFixed(2)}
              </>
            )}
'@

Write-Host "== Step 3: CSS - SELL tag colour + icon style ==" -ForegroundColor Cyan
Edit-File 'frontend/src/components/quotations/design/catalog-item-field.css' @'
@media (prefers-reduced-motion: reduce) {
  .q-catalog-search-option__thumb {
    transition: none;
  }
'@ @'
/* ---- change4: SELL tag = amber (was green), animated pound icon next to the price ---- */
.q-catalog-search-option__tag.q-catalog-search-option__tag--sell {
  background: #fef3c7;
  border-color: #fcd34d;
  color: #92400e;
}

.q-catalog-search-option__amount {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 1px;
}

.q-catalog-search-option__currency {
  display: inline-flex;
  align-items: center;
  color: #a00000;
}

@media (prefers-reduced-motion: reduce) {
  .q-catalog-search-option__thumb {
    transition: none;
  }
'@

Write-Host ""
Write-Host "Done. Refresh the frontend and open Add Catalogue Item." -ForegroundColor Cyan