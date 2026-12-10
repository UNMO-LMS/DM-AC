// pound sterling - from AnimateIcons / Lucide (https://animateicons.in)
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

export interface PoundSterlingIconHandle {
  startAnimation: () => void;
  stopAnimation: () => void;
}

interface PoundSterlingIconProps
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

const PoundSterlingIcon = forwardRef<PoundSterlingIconHandle, PoundSterlingIconProps>(
  (
    { onMouseEnter, onMouseLeave, className, size = 24, duration = 1, isAnimated = true, color, ...props },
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

    const svgVariants: Variants = {
      normal: { scale: 1, rotate: 0, y: 0 },
      animate: {
        scale: [1, 1.06, 1],
        rotate: [0, -2, 2, 0],
        y: [0, -1, 0],
        transition: { duration: 1.2 * duration, ease: "easeInOut" },
      },
    };

    const stroke = (delay: number, from: number): Variants => ({
      normal: { pathLength: 1, opacity: 1 },
      animate: {
        pathLength: [0, 1],
        opacity: [from, 1],
        transition: { duration: (delay < 0.1 ? 0.6 : 0.55) * duration, ease: "easeInOut", delay },
      },
    });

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
            variants={svgVariants}
            className="lucide lucide-pound-sterling-icon lucide-pound-sterling"
          >
            <g opacity={0.35}>
              <path d="M18 7c0-5.333-8-5.333-8 0" />
              <path d="M10 7v14" />
              <path d="M6 21h12" />
              <path d="M6 13h10" />
            </g>
            <m.path d="M18 7c0-5.333-8-5.333-8 0" pathLength={1} variants={stroke(0.06, 0.7)} initial="normal" animate={controls} />
            <m.path d="M6 13h10" pathLength={1} variants={stroke(0.16, 0.7)} initial="normal" animate={controls} />
            <m.path d="M10 7v14" pathLength={1} variants={stroke(0.26, 0.8)} initial="normal" animate={controls} />
            <m.path d="M6 21h12" pathLength={1} variants={stroke(0.36, 0.8)} initial="normal" animate={controls} />
          </m.svg>
        </m.div>
      </LazyMotion>
    );
  },
);

PoundSterlingIcon.displayName = "PoundSterlingIcon";
export { PoundSterlingIcon };