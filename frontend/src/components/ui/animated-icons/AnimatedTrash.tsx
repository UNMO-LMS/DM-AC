// Drop-in replacement for lucide <Trash2 /> that animates (lid opens, bin bounces) whenever the
// closest <button> / <a> / [role=button] around it is hovered or focused - no ref wiring needed.
// Usage:  <button ...><AnimatedTrash size={14} /></button>
"use client";

import { useEffect, useRef } from "react";
import { Trash2Icon, type Trash2IconHandle } from "./Trash2Icon";

export interface AnimatedTrashProps {
  size?: number;
  strokeWidth?: number;
  duration?: number;
  className?: string;
}

export function AnimatedTrash({ size = 16, strokeWidth = 2, duration = 1, className }: AnimatedTrashProps) {
  const iconRef = useRef<Trash2IconHandle>(null);
  const hostRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const target = (host.closest("button, a, [role='button']") as HTMLElement | null) ?? host;
    const start = () => iconRef.current?.startAnimation();
    const stop = () => iconRef.current?.stopAnimation();
    target.addEventListener("mouseenter", start);
    target.addEventListener("mouseleave", stop);
    target.addEventListener("focusin", start);
    target.addEventListener("focusout", stop);
    return () => {
      target.removeEventListener("mouseenter", start);
      target.removeEventListener("mouseleave", stop);
      target.removeEventListener("focusin", start);
      target.removeEventListener("focusout", stop);
    };
  }, []);

  return (
    <span
      ref={hostRef}
      aria-hidden="true"
      className={`q-animated-trash inline-flex items-center justify-center${className ? " " + className : ""}`}
    >
      <Trash2Icon ref={iconRef} size={size} strokeWidth={strokeWidth} duration={duration} />
    </span>
  );
}

export default AnimatedTrash;
