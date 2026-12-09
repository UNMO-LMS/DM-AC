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
