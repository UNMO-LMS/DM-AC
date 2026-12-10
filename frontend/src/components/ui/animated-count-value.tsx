"use client";

import { useEffect, useRef } from "react";
import { motion, useInView, useReducedMotion, useSpring, useTransform } from "motion/react";
import { cn } from "@/lib/utils";

/**
 * Counts up the number inside a formatted string when it scrolls into view
 * (same spring as AnimatedStatsCard). Works for "6", "2m", "Â£108.04", "Â£1,250.00".
 * Strings with more than one number (e.g. "1h 30m") are shown as-is.
 */
const PATTERN = /^([^\d-]*)(-?[\d,]*\.?\d+)([^\d]*)$/;

export function AnimatedCountValue({ value, className }: { value: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const reduced = useReducedMotion();

  const match = PATTERN.exec(value.trim());
  const prefix = match?.[1] ?? "";
  const rawNum = match?.[2] ?? "0";
  const suffix = match?.[3] ?? "";
  const target = Number(rawNum.replace(/,/g, ""));
  const decimals = rawNum.includes(".") ? rawNum.split(".")[1].length : 0;
  const grouped = rawNum.includes(",");

  const spring = useSpring(0, { damping: 50, stiffness: 200, mass: 1 });
  const text = useTransform(spring, (n) => {
    const num = grouped
      ? n.toLocaleString("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
      : n.toFixed(decimals);
    return `${prefix}${num}${suffix}`;
  });

  const animatable = match !== null && Number.isFinite(target);

  useEffect(() => {
    if (!animatable) return;
    if (reduced) spring.jump(target);
    else if (inView) spring.set(target);
  }, [inView, target, reduced, spring, animatable]);

  if (!animatable) {
    return (
      <span ref={ref} className={className}>
        {value}
      </span>
    );
  }

  return (
    <motion.span ref={ref} className={cn("tabular-nums", className)} aria-label={value}>
      {text}
    </motion.span>
  );
}

export default AnimatedCountValue;