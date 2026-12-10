# change1.ps1 - BOM & Routing overlay: animated Boxes icon + underline link in the IT# thumb (FRONTEND ONLY)
#   Step 1) NEW  frontend/src/components/ui/underline-link.tsx                 : UnderlineLink (shadcn-style, /components/ui)
#   Step 2) NEW  frontend/src/components/ui/animated-icons/BoxesIcon.tsx       : animated Boxes icon (AnimateIcons, MIT)
#   Step 3) NEW  frontend/src/components/quotations/AssemblyCodeThumb.tsx      : icon on top, IT#xxxx under it (underline link)
#   Step 4) EDIT frontend/src/components/quotations/QuotationBomRoutingOverlay.tsx : use AssemblyCodeThumb
#   Step 5) EDIT frontend/src/index.css (append once)                          : thumb layout (column, gap)
# Backend, mariadb, mariadb-data: NOT touched.
# Run from: D:\Rozmarrah-CUST\DigiAmplify\MRP-System\Workings\Project\ampracore\Code2
#   powershell -ExecutionPolicy Bypass -File .\change1.ps1

$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root "frontend\src"))) {
  if ($PSScriptRoot -and (Test-Path (Join-Path $PSScriptRoot "frontend\src"))) { $root = $PSScriptRoot }
  else { throw "frontend\src not found. Run this script from the Code2 folder." }
}
$src = Join-Path $root "frontend\src"
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Write-NewFile($rel, $content) {
  $p = Join-Path $src $rel
  $dir = Split-Path $p -Parent
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
  [System.IO.File]::WriteAllText($p, ($content -replace "`r`n", "`n"), $utf8)
  Write-Host "  [write] $rel" -ForegroundColor Green
}

# ---------------- Step 1: UnderlineLink ----------------
Write-Host "Step 1) underline-link.tsx" -ForegroundColor Cyan
Write-NewFile "components\ui\underline-link.tsx" @'
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * Classes that draw the underline. Apply them to your router's link
 * component to get the same effect.
 */
export const underlineLinkClassName =
  "bg-[linear-gradient(currentColor,currentColor)] bg-[length:0%_1px] bg-[position:100%_100%] bg-no-repeat box-decoration-clone pb-px transition-[background-size] duration-300 ease-out hover:bg-[length:100%_1px] hover:bg-[position:0%_100%] focus-visible:bg-[length:100%_1px] focus-visible:bg-[position:0%_100%] motion-reduce:transition-none";

/**
 * A link whose underline draws in from the left on hover and focus, and
 * leaves to the right. It follows the text across line breaks.
 */
export function UnderlineLink({ className, ...props }: ComponentProps<"a">) {
  return <a className={cn(underlineLinkClassName, className)} {...props} />;
}

export default UnderlineLink;
'@

# ---------------- Step 2: BoxesIcon ----------------
Write-Host "Step 2) BoxesIcon.tsx" -ForegroundColor Cyan
Write-NewFile "components\ui\animated-icons\BoxesIcon.tsx" @'
// boxes - from AnimateIcons / Lucide (https://animateicons.in)
// Author: Avijit Dey (@avijit07x)
// License: MIT. Source: https://github.com/Avijit07x/animateicons
"use client";

import { cn } from "@/lib/utils";
import type { Variants } from "motion/react";
import { LazyMotion, domMin, m, useAnimation, useReducedMotion } from "motion/react";
import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useRef,
  type HTMLAttributes,
  type MouseEvent,
} from "react";

export interface BoxesIconHandle {
  startAnimation: () => void;
  stopAnimation: () => void;
}

interface BoxesIconProps
  extends Omit<
    HTMLAttributes<HTMLDivElement>,
    | "color"
    | "onDrag"
    | "onDragStart"
    | "onDragEnd"
    | "onAnimationStart"
    | "onAnimationEnd"
    | "onAnimationIteration"
  > {
  size?: number;
  duration?: number;
  isAnimated?: boolean;
  color?: string;
}

const BoxesIcon = forwardRef<BoxesIconHandle, BoxesIconProps>(
  (
    { onMouseEnter, onMouseLeave, className, size = 24, duration = 0.6, isAnimated = true, color, ...props },
    ref,
  ) => {
    const controls = useAnimation();
    const reduced = useReducedMotion();
    const isControlled = useRef(false);

    useImperativeHandle(ref, () => {
      isControlled.current = true;
      return {
        startAnimation: () => (reduced ? controls.start("normal") : controls.start("animate")),
        stopAnimation: () => controls.start("normal"),
      };
    });

    const handleEnter = useCallback(
      (e: MouseEvent<HTMLDivElement>) => {
        if (!isAnimated || reduced) return;
        if (!isControlled.current) controls.start("animate");
        else onMouseEnter?.(e);
      },
      [controls, reduced, isAnimated, onMouseEnter],
    );

    const handleLeave = useCallback(
      (e: MouseEvent<HTMLDivElement>) => {
        if (!isControlled.current) controls.start("normal");
        else onMouseLeave?.(e);
      },
      [controls, onMouseLeave],
    );

    const iconVariants: Variants = {
      normal: { scale: 1 },
      animate: { scale: [1, 1.04, 1], transition: { duration, ease: [0.22, 1, 0.36, 1] } },
    };

    const groupVariants: Variants = {
      normal: { y: 0 },
      animate: (i: number) => ({
        y: [0, -2 - i, 0],
        transition: { duration: duration * 0.9, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] },
      }),
    };

    return (
      <LazyMotion features={domMin} strict>
        <m.div
          className={cn("inline-flex items-center justify-center", className)}
          onMouseEnter={handleEnter}
          onMouseLeave={handleLeave}
          {...props}
          style={{ color, ...props.style }}
        >
          <m.svg
            xmlns="http://www.w3.org/2000/svg"
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            animate={controls}
            initial="normal"
            variants={iconVariants}
          >
            <m.g variants={groupVariants} custom={2} animate={controls} initial="normal">
              <path d="M2.97 12.92A2 2 0 0 0 2 14.63v3.24a2 2 0 0 0 .97 1.71l3 1.8a2 2 0 0 0 2.06 0L12 19v-5.5l-5-3-4.03 2.42Z" />
              <path d="m7 16.5-4.74-2.85" />
              <path d="m7 16.5 5-3" />
              <path d="M7 16.5v5.17" />
            </m.g>
            <m.g variants={groupVariants} custom={1} animate={controls} initial="normal">
              <path d="M12 13.5V19l3.97 2.38a2 2 0 0 0 2.06 0l3-1.8a2 2 0 0 0 .97-1.71v-3.24a2 2 0 0 0-.97-1.71L17 10.5l-5 3Z" />
              <path d="m17 16.5-5-3" />
              <path d="m17 16.5 4.74-2.85" />
              <path d="M17 16.5v5.17" />
            </m.g>
            <m.g variants={groupVariants} custom={0} animate={controls} initial="normal">
              <path d="M7.97 4.42A2 2 0 0 0 7 6.13v4.37l5 3 5-3V6.13a2 2 0 0 0-.97-1.71l-3-1.8a2 2 0 0 0-2.06 0l-3 1.8Z" />
              <path d="M12 8 7.26 5.15" />
              <path d="m12 8 4.74-2.85" />
              <path d="M12 13.5V8" />
            </m.g>
          </m.svg>
        </m.div>
      </LazyMotion>
    );
  },
);

BoxesIcon.displayName = "BoxesIcon";
export { BoxesIcon };
'@

# ---------------- Step 3: AssemblyCodeThumb ----------------
Write-Host "Step 3) AssemblyCodeThumb.tsx" -ForegroundColor Cyan
Write-NewFile "components\quotations\AssemblyCodeThumb.tsx" @'
import { useRef } from "react";
import { BoxesIcon, type BoxesIconHandle } from "@/components/ui/animated-icons/BoxesIcon";
import { UnderlineLink } from "@/components/ui/underline-link";

interface AssemblyCodeThumbProps {
  code: string;
  href?: string;
}

/** Thumb box in the BOM & Routing header: animated Boxes icon on top, item code (underline link) below. */
export function AssemblyCodeThumb({ code, href }: AssemblyCodeThumbProps) {
  const iconRef = useRef<BoxesIconHandle>(null);

  return (
    <div
      className="q-bom-routing-overlay__assembly-thumb q-bom-routing-overlay__assembly-thumb--icon"
      data-testid="bom-routing-assembly-thumb"
      onMouseEnter={() => iconRef.current?.startAnimation()}
      onMouseLeave={() => iconRef.current?.stopAnimation()}
    >
      <BoxesIcon ref={iconRef} size={20} className="text-[#991b1b]" aria-hidden />
      {href ? (
        <UnderlineLink
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          title={`Open ${code}`}
          className="leading-none text-[#64748b] hover:text-[#991b1b] focus-visible:outline-none"
        >
          {code}
        </UnderlineLink>
      ) : (
        <span className="leading-none">{code}</span>
      )}
    </div>
  );
}

export default AssemblyCodeThumb;
'@

# ---------------- Step 4: Overlay edit ----------------
Write-Host "Step 4) QuotationBomRoutingOverlay.tsx" -ForegroundColor Cyan
$ovRel = "components\quotations\QuotationBomRoutingOverlay.tsx"
$ov = Join-Path $src $ovRel
if (-not (Test-Path $ov)) { throw "Not found: $ovRel" }
$txt = [System.IO.File]::ReadAllText($ov)
$nl = if ($txt.Contains("`r`n")) { "`r`n" } else { "`n" }

if ($txt.Contains("<AssemblyCodeThumb")) {
  Write-Host "  [skip] already patched" -ForegroundColor Yellow
} else {
  Copy-Item $ov "$ov.bak-change1" -Force
  # 4a) import
  $anchor = 'import { QuotationBomRoutingSkeleton } from "./QuotationBomRoutingSkeleton";'
  if (-not $txt.Contains($anchor)) { throw "Import anchor not found in overlay" }
  $txt = $txt.Replace($anchor, $anchor + $nl + 'import { AssemblyCodeThumb } from "./AssemblyCodeThumb";')

  # 4b) thumb markup (whitespace tolerant)
  $pattern = '<div className="q-bom-routing-overlay__assembly-thumb" aria-hidden>\s*\{assemblyCode\}\s*</div>'
  if (-not [regex]::IsMatch($txt, $pattern)) { throw "Thumb markup not found in overlay (file changed?)" }
  $replacement = '<AssemblyCodeThumb' + $nl +
    '                    code={assemblyCode}' + $nl +
    '                    href={Number.isFinite(itemId) && itemId > 0 ? itemDetailHref(itemId) : undefined}' + $nl +
    '                  />'
  $txt = [regex]::Replace($txt, $pattern, { param($mm) $replacement }, 1)
  [System.IO.File]::WriteAllText($ov, $txt, $utf8)
  Write-Host "  [edit] $ovRel  (backup: .bak-change1)" -ForegroundColor Green
}

# ---------------- Step 5: CSS ----------------
Write-Host "Step 5) index.css" -ForegroundColor Cyan
$css = Join-Path $src "index.css"
$cssTxt = [System.IO.File]::ReadAllText($css)
if ($cssTxt.Contains("change1: assembly thumb icon")) {
  Write-Host "  [skip] css already added" -ForegroundColor Yellow
} else {
  $block = @'

/* change1: assembly thumb icon (BOM & Routing) */
.q-bom-routing-overlay .q-bom-routing-overlay__assembly-thumb--icon {
  flex-direction: column;
  gap: 6px;
  text-align: center;
  cursor: default;
}
.q-bom-routing-overlay .q-bom-routing-overlay__assembly-thumb--icon a {
  cursor: pointer;
}
'@
  [System.IO.File]::AppendAllText($css, ($block -replace "`r?`n", $nl), $utf8)
  Write-Host "  [append] index.css" -ForegroundColor Green
}

Write-Host ""
Write-Host "change1 applied. Restart/refresh the frontend dev server (npm run dev in frontend)." -ForegroundColor Cyan
Write-Host "Undo overlay: copy QuotationBomRoutingOverlay.tsx.bak-change1 back over the .tsx" -ForegroundColor DarkGray