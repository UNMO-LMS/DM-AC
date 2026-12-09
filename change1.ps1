# change37.ps1  -  Add Item + Add adjustment menus: baqi sab icons bhi animated
#
#  Add Item menu:
#     Add Subcontract Item : HandshakeIcon  (haath milte hain, halka jhatka)
#     Create temporary item: ClockIcon      (suyi ek chakkar lagati ha)
#  Add adjustment menu (poori row par hover / focus karo to icon chalta ha):
#     Discount             : PercentIcon    (line draw + dono circle pop)
#     Certification Fee    : BadgeCheckIcon (badge ubharta ha, tick dobara draw)
#     Shipping Cost        : TruckIcon      (aage chalta ha, sadak ke jhatke)
#
#  Sirf frontend UI. Naye files:
#     frontend/src/components/ui/animated-icons/IconShell.tsx   (sab icons ka shared code)
#     frontend/src/components/ui/animated-icons/MenuIcons.tsx   (5 icons)
#  Edit:
#     frontend/src/components/quotations/QuotationSummaryCard.tsx
#  CSS change36 wali hi kaam karti ha (q-anim-icon), is ma nayi CSS nahi.
#
#  Pehle change36 chalna zaroori ha.  Safe to run twice.  Backup nahi banta.
#  Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change37.ps1
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Read-F($p) { if (-not (Test-Path $p)) { throw "Code2 folder se chalao (file nahi mili: $p)" }; [IO.File]::ReadAllText($p) }
function Write-F($p, $t) { [IO.File]::WriteAllText($p, (($t.TrimEnd()) -replace "`r?`n", "`r`n") + "`r`n", $utf8) }
function LF($s) { return ($s -replace "`r`n", "`n") }
function Replace-Once([string]$text, [string]$old, [string]$new, [string]$what) {
  $old = LF $old; $new = LF $new
  $i = $text.IndexOf($old)
  if ($i -lt 0) { throw "Anchor nahi mila ($what). File badal chuki ha - mujhe QuotationSummaryCard.tsx bhej do." }
  if ($text.IndexOf($old, $i + $old.Length) -ge 0) { throw "Anchor ek se zyada baar mila ($what)." }
  return $text.Substring(0, $i) + $new + $text.Substring($i + $old.Length)
}

$cardF   = Join-Path $root "frontend/src/components/quotations/QuotationSummaryCard.tsx"
$iconDir = Join-Path $root "frontend/src/components/ui/animated-icons"
$shellF  = Join-Path $iconDir "IconShell.tsx"
$iconsF  = Join-Path $iconDir "MenuIcons.tsx"

$card = LF (Read-F $cardF)

if ($card -notmatch "LayoutListIcon") { throw "Pehle change36.ps1 chalao (QuotationSummaryCard ma LayoutListIcon nahi mila)." }
if ($card -match "MenuIcons") {
  Write-Host "change37 pehle se applied ha - skip" -ForegroundColor Yellow
  exit 0
}

# ---------------------------------------------------------------- 1) icon files
if (-not (Test-Path $iconDir)) { New-Item -ItemType Directory -Path $iconDir | Out-Null }

$shellSrc = @'
// Shared shell for the animated menu icons (same pattern as AnimateIcons: https://animateicons.in, MIT).
// Parent can call ref.startAnimation() / stopAnimation() (e.g. on row hover); without a ref the icon animates on its own hover.
"use client";

import { cn } from "@/lib/utils";
import {
  LazyMotion,
  domMin,
  m,
  useAnimation,
  useReducedMotion,
} from "motion/react";
import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useRef,
  type HTMLAttributes,
} from "react";

export interface MenuIconHandle {
  startAnimation: () => void;
  stopAnimation: () => void;
}

export interface MenuIconProps extends Omit<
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
  isAnimated?: boolean;
  color?: string;
}

export const IconShell = forwardRef<MenuIconHandle, MenuIconProps>(
  (
    {
      className,
      size = 24,
      isAnimated = true,
      color,
      onMouseEnter,
      onMouseLeave,
      children,
      ...props
    },
    ref,
  ) => {
    const controls = useAnimation();
    const reduced = useReducedMotion();
    const isControlled = useRef(false);

    useImperativeHandle(ref, () => {
      isControlled.current = true;
      return {
        startAnimation: () =>
          reduced ? controls.start("normal") : controls.start("animate"),
        stopAnimation: () => controls.start("normal"),
      };
    });

    const handleEnter = useCallback(
      (e: React.MouseEvent<HTMLDivElement>) => {
        if (!isAnimated || reduced) return;
        if (!isControlled.current) controls.start("animate");
        else onMouseEnter?.(e);
      },
      [controls, reduced, isAnimated, onMouseEnter],
    );

    const handleLeave = useCallback(
      (e: React.MouseEvent<HTMLDivElement>) => {
        if (!isControlled.current) controls.start("normal");
        else onMouseLeave?.(e);
      },
      [controls, onMouseLeave],
    );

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
          >
            {children}
          </m.svg>
        </m.div>
      </LazyMotion>
    );
  },
);

IconShell.displayName = "IconShell";
'@

$iconsSrc = @'
// Animated menu icons: Handshake, Clock, Percent, BadgeCheck, Truck.
// Shapes: Lucide (ISC, https://lucide.dev). Animation pattern: AnimateIcons (MIT, https://animateicons.in).
"use client";

import type { Variants } from "motion/react";
import { m } from "motion/react";
import { forwardRef } from "react";
import { IconShell, type MenuIconHandle, type MenuIconProps } from "./IconShell";

export type { MenuIconHandle, MenuIconProps };

const box = (x: number, y: number) =>
  ({ transformBox: "view-box", originX: `${x}px`, originY: `${y}px` }) as const;

/* ---------- Handshake: haath milte hain (halka sa jhatka + bara) ---------- */
const handshakeV: Variants = {
  normal: { scale: 1, rotate: 0 },
  animate: {
    scale: [1, 1.14, 0.96, 1.06, 1],
    rotate: [0, -7, 5, -3, 0],
    transition: { duration: 0.7, ease: "easeInOut" },
  },
};

export const HandshakeIcon = forwardRef<MenuIconHandle, MenuIconProps>((props, ref) => (
  <IconShell ref={ref} {...props}>
    <m.g variants={handshakeV} style={box(12, 12)}>
      <path d="m11 17 2 2a1 1 0 1 0 3-3" />
      <path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4" />
      <path d="m21 3 1 11h-2" />
      <path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3" />
      <path d="M3 4h8" />
    </m.g>
  </IconShell>
));
HandshakeIcon.displayName = "HandshakeIcon";

/* ---------- Clock: suyi ghoom kar wapas aati ha ---------- */
const handV: Variants = {
  normal: { rotate: 0 },
  animate: {
    rotate: [0, 360],
    transition: { duration: 0.9, ease: "easeInOut" },
  },
};

export const ClockIcon = forwardRef<MenuIconHandle, MenuIconProps>((props, ref) => (
  <IconShell ref={ref} {...props}>
    <circle cx="12" cy="12" r="10" />
    <m.path d="M12 6v6l4 2" variants={handV} style={box(12, 12)} />
  </IconShell>
));
ClockIcon.displayName = "ClockIcon";

/* ---------- Percent: line draw hoti ha, dono circle pop karte hain ---------- */
const slashV: Variants = {
  normal: { pathLength: 1 },
  animate: {
    pathLength: [0, 1],
    transition: { duration: 0.45, ease: "easeOut" },
  },
};

const dotV: Variants = {
  normal: { scale: 1 },
  animate: (i: number) => ({
    scale: [0.5, 1.25, 1],
    transition: { duration: 0.4, delay: 0.15 + i * 0.1, ease: "easeOut" },
  }),
};

export const PercentIcon = forwardRef<MenuIconHandle, MenuIconProps>((props, ref) => (
  <IconShell ref={ref} {...props}>
    <m.line x1="19" x2="5" y1="5" y2="19" variants={slashV} />
    <m.circle cx="6.5" cy="6.5" r="2.5" variants={dotV} custom={0} style={box(6.5, 6.5)} />
    <m.circle cx="17.5" cy="17.5" r="2.5" variants={dotV} custom={1} style={box(17.5, 17.5)} />
  </IconShell>
));
PercentIcon.displayName = "PercentIcon";

/* ---------- BadgeCheck: badge thora ubharta ha, tick dobara draw hota ha ---------- */
const badgeV: Variants = {
  normal: { scale: 1 },
  animate: {
    scale: [1, 1.12, 1],
    transition: { duration: 0.4, ease: "easeOut" },
  },
};

const tickV: Variants = {
  normal: { pathLength: 1, opacity: 1 },
  animate: {
    pathLength: [0, 1],
    opacity: [0, 1],
    transition: { duration: 0.4, delay: 0.15, ease: "easeOut" },
  },
};

export const BadgeCheckIcon = forwardRef<MenuIconHandle, MenuIconProps>((props, ref) => (
  <IconShell ref={ref} {...props}>
    <m.path
      d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76"
      variants={badgeV}
      style={box(12, 12)}
    />
    <m.path d="m16 9-5.5 5.5L8 12" variants={tickV} />
  </IconShell>
));
BadgeCheckIcon.displayName = "BadgeCheckIcon";

/* ---------- Truck: aage chalta ha aur sadak ke jhatke khata ha ---------- */
const truckV: Variants = {
  normal: { x: 0, y: 0 },
  animate: {
    x: [0, 2.5, -1, 1.5, 0],
    y: [0, -0.8, 0.4, -0.5, 0],
    transition: { duration: 0.7, ease: "easeInOut" },
  },
};

export const TruckIcon = forwardRef<MenuIconHandle, MenuIconProps>((props, ref) => (
  <IconShell ref={ref} {...props}>
    <m.g variants={truckV}>
      <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
      <path d="M15 18H9" />
      <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
      <circle cx="17" cy="18" r="2" />
      <circle cx="7" cy="18" r="2" />
    </m.g>
  </IconShell>
));
TruckIcon.displayName = "TruckIcon";
'@

Write-F $shellF $shellSrc
Write-F $iconsF $iconsSrc
Write-Host "animated-icons/IconShell.tsx + MenuIcons.tsx ban gaye" -ForegroundColor Green

# ---------------------------------------------------------------- 2) QuotationSummaryCard.tsx
$o = @'
AlertTriangle, Percent, BadgeCheck, Truck } from "lucide-react";
'@
$n = @'
AlertTriangle } from "lucide-react";
'@
$card = Replace-Once $card $o $n "lucide import"

$o = @'
import { NotebookPenIcon, type NotebookPenIconHandle } from "../ui/animated-icons/NotebookPenIcon";
'@
$n = @'
import { NotebookPenIcon, type NotebookPenIconHandle } from "../ui/animated-icons/NotebookPenIcon";
import { HandshakeIcon, ClockIcon, PercentIcon, BadgeCheckIcon, TruckIcon, type MenuIconHandle } from "../ui/animated-icons/MenuIcons";
'@
$card = Replace-Once $card $o $n "imports"

$o = @'
  const manualIconRef = useRef<NotebookPenIconHandle>(null);
'@
$n = @'
  const manualIconRef = useRef<NotebookPenIconHandle>(null);
  const iconRefs = useRef<Record<string, MenuIconHandle | null>>({});
  const playIcon = (k?: string) => {
    if (k === "catalogue") catalogueIconRef.current?.startAnimation();
    else if (k === "manual") manualIconRef.current?.startAnimation();
    else if (k) iconRefs.current[k]?.startAnimation();
  };
  const stopIcon = (k?: string) => {
    if (k === "catalogue") catalogueIconRef.current?.stopAnimation();
    else if (k === "manual") manualIconRef.current?.stopAnimation();
    else if (k) iconRefs.current[k]?.stopAnimation();
  };
'@
$card = Replace-Once $card $o $n "refs"

$o = @'
{ label: "Add Subcontract Item", icon: Handshake, onClick: onOpenCreateSubcontract },
'@
$n = @'
{ label: "Add Subcontract Item", icon: Handshake, anim: "subcontract" as const, onClick: onOpenCreateSubcontract },
'@
$card = Replace-Once $card $o $n "subcontract item"

$o = @'
{ label: "Create temporary item", icon: Clock, onClick: () => onOpenCreateTemporaryItem?.() },
'@
$n = @'
{ label: "Create temporary item", icon: Clock, anim: "temporary" as const, onClick: () => onOpenCreateTemporaryItem?.() },
'@
$card = Replace-Once $card $o $n "temporary item"

$o = @'
                      onMouseEnter={() => { if (item.anim === "catalogue") catalogueIconRef.current?.startAnimation(); if (item.anim === "manual") manualIconRef.current?.startAnimation(); }}
                      onMouseLeave={() => { if (item.anim === "catalogue") catalogueIconRef.current?.stopAnimation(); if (item.anim === "manual") manualIconRef.current?.stopAnimation(); }}
                      onFocus={() => { if (item.anim === "catalogue") catalogueIconRef.current?.startAnimation(); if (item.anim === "manual") manualIconRef.current?.startAnimation(); }}
                      onBlur={() => { if (item.anim === "catalogue") catalogueIconRef.current?.stopAnimation(); if (item.anim === "manual") manualIconRef.current?.stopAnimation(); }}
'@
$n = @'
                      onMouseEnter={() => playIcon(item.anim)}
                      onMouseLeave={() => stopIcon(item.anim)}
                      onFocus={() => playIcon(item.anim)}
                      onBlur={() => stopIcon(item.anim)}
'@
$card = Replace-Once $card $o $n "menu handlers"

$o = @'
                        ) : (
                          <item.icon className="q-anchored-menu__option-icon" strokeWidth={2} />
                        )}
'@
$n = @'
                        ) : item.anim === "subcontract" ? (
                          <HandshakeIcon ref={(h) => { iconRefs.current.subcontract = h; }} size={16} className="q-anchored-menu__option-icon q-anim-icon" />
                        ) : item.anim === "temporary" ? (
                          <ClockIcon ref={(h) => { iconRefs.current.temporary = h; }} size={16} className="q-anchored-menu__option-icon q-anim-icon" />
                        ) : (
                          <item.icon className="q-anchored-menu__option-icon" strokeWidth={2} />
                        )}
'@
$card = Replace-Once $card $o $n "menu icon fallthrough"

$o = @'
                  <div className="px-4 py-2.5 flex items-center justify-between">
                    <span className="q-anchored-menu__option-leading">
                      <Percent className="q-anchored-menu__option-icon" strokeWidth={2} />
'@
$n = @'
                  <div
                    className="px-4 py-2.5 flex items-center justify-between"
                    onMouseEnter={() => playIcon("discount")}
                    onMouseLeave={() => stopIcon("discount")}
                    onFocus={() => playIcon("discount")}
                    onBlur={() => stopIcon("discount")}
                  >
                    <span className="q-anchored-menu__option-leading">
                      <PercentIcon ref={(h) => { iconRefs.current.discount = h; }} size={16} className="q-anchored-menu__option-icon q-anim-icon" />
'@
$card = Replace-Once $card $o $n "adjustment row discount"

$o = @'
                  <div className="px-4 py-2.5 flex items-center justify-between">
                    <span className="q-anchored-menu__option-leading">
                      <BadgeCheck className="q-anchored-menu__option-icon" strokeWidth={2} />
'@
$n = @'
                  <div
                    className="px-4 py-2.5 flex items-center justify-between"
                    onMouseEnter={() => playIcon("certification")}
                    onMouseLeave={() => stopIcon("certification")}
                    onFocus={() => playIcon("certification")}
                    onBlur={() => stopIcon("certification")}
                  >
                    <span className="q-anchored-menu__option-leading">
                      <BadgeCheckIcon ref={(h) => { iconRefs.current.certification = h; }} size={16} className="q-anchored-menu__option-icon q-anim-icon" />
'@
$card = Replace-Once $card $o $n "adjustment row certification"

$o = @'
                  <div className="px-4 py-2.5 flex items-center justify-between">
                    <span className="q-anchored-menu__option-leading">
                      <Truck className="q-anchored-menu__option-icon" strokeWidth={2} />
'@
$n = @'
                  <div
                    className="px-4 py-2.5 flex items-center justify-between"
                    onMouseEnter={() => playIcon("shipping")}
                    onMouseLeave={() => stopIcon("shipping")}
                    onFocus={() => playIcon("shipping")}
                    onBlur={() => stopIcon("shipping")}
                  >
                    <span className="q-anchored-menu__option-leading">
                      <TruckIcon ref={(h) => { iconRefs.current.shipping = h; }} size={16} className="q-anchored-menu__option-icon q-anim-icon" />
'@
$card = Replace-Once $card $o $n "adjustment row shipping"


Write-F $cardF $card
Write-Host "QuotationSummaryCard.tsx update hua" -ForegroundColor Green

Write-Host "`nchange37 done. Browser refresh karo -> Add Item aur Add adjustment kholo -> options par mouse le jao." -ForegroundColor Cyan