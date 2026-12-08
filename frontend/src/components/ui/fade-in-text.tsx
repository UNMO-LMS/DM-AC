"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

export interface FadeInTextProps {
  children: ReactNode;
  className?: string;
  /** Delay before the fade starts, in seconds. */
  delay?: number;
}

const ENTER_DURATION_S = 0.42;
const ENTER_EASE = [0.2, 0, 0, 1] as const;

/**
 * FadeInText - same enter animation as FadeThrough (fade + soft rise + blur),
 * but plays once whenever it mounts (page reload, route open). Respects
 * prefers-reduced-motion.
 */
export default function FadeInText({ children, className = "", delay = 0 }: FadeInTextProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      className={className}
      initial={
        shouldReduceMotion
          ? { opacity: 1 }
          : { opacity: 0, y: 6, filter: "blur(2px)" }
      }
      transition={
        shouldReduceMotion
          ? { duration: 0 }
          : { duration: ENTER_DURATION_S, ease: ENTER_EASE, delay }
      }
    >
      {children}
    </motion.div>
  );
}
