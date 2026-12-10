// Animated trash icon: lid lifts and tilts, body shakes. Shape: Lucide trash-2 (ISC, https://lucide.dev).
// Animation pattern: AnimateIcons (MIT, https://animateicons.in). Same IconShell as the other menu icons.
"use client";

import type { Variants } from "motion/react";
import { m } from "motion/react";
import { forwardRef } from "react";
import { IconShell, type MenuIconHandle, type MenuIconProps } from "./IconShell";

export type { MenuIconHandle, MenuIconProps };

const box = (x: number, y: number) =>
  ({ transformBox: "view-box", originX: `${x}px`, originY: `${y}px` }) as const;

const lidV: Variants = {
  normal: { y: 0, rotate: 0 },
  animate: {
    y: [0, -2, -2, 0],
    rotate: [0, -12, -12, 0],
    transition: { duration: 0.55, ease: "easeInOut" },
  },
};

const bodyV: Variants = {
  normal: { x: 0 },
  animate: {
    x: [0, -0.8, 0.8, -0.5, 0],
    transition: { duration: 0.45, ease: "easeInOut", delay: 0.1 },
  },
};

export const TrashIcon = forwardRef<MenuIconHandle, MenuIconProps>((props, ref) => (
  <IconShell ref={ref} {...props}>
    <m.g variants={lidV} style={box(12, 6)}>
      <path d="M3 6h18" />
      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
    </m.g>
    <m.g variants={bodyV} style={box(12, 14)}>
      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <line x1="10" x2="10" y1="11" y2="17" />
      <line x1="14" x2="14" y1="11" y2="17" />
    </m.g>
  </IconShell>
));
TrashIcon.displayName = "TrashIcon";