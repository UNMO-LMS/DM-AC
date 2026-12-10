"use client";

import * as React from "react";
import { motion, useInView, useSpring, useTransform } from "framer-motion";
import { cn } from "@/lib/utils";

interface AnimatedStatsCardProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  primaryValue: number;
  secondaryValue: number;
  secondaryLabel: string;
  icon: React.ReactNode;
}

const AnimatedStatsCard = React.forwardRef<HTMLDivElement, AnimatedStatsCardProps>(
  ({ title, primaryValue, secondaryValue, secondaryLabel, icon, className, ...props }, ref) => {
    const cardRef = React.useRef<HTMLDivElement>(null);
    React.useImperativeHandle(ref, () => cardRef.current as HTMLDivElement);
    const isInView = useInView(cardRef, { once: true, margin: "-100px" });

    const spring = useSpring(0, { damping: 50, stiffness: 200, mass: 1 });
    const displayValue = useTransform(spring, (current) => current.toFixed(1));

    React.useEffect(() => {
      if (isInView) spring.set(primaryValue);
    }, [isInView, primaryValue, spring]);

    return (
      <div
        ref={cardRef}
        className={cn(
          "relative isolate flex w-full max-w-sm flex-col overflow-hidden rounded-2xl p-6",
          "bg-primary text-primary-foreground",
          "shadow-lg transition-all hover:shadow-2xl",
          "before:absolute before:inset-0 before:-z-10 before:bg-[radial-gradient(circle_at_50%_50%,hsl(var(--primary-foreground)/0.05)_2%,transparent_2%)] before:bg-[length:20px_20px]",
          className,
        )}
        {...props}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium text-primary-foreground/90">{title}</h2>
          <div className="rounded-full bg-primary-foreground/10 p-2">{icon}</div>
        </div>

        <div className="z-10 flex flex-1 items-end justify-between gap-4 pt-8">
          <div className="flex items-baseline" aria-live="polite">
            <motion.h1 className="text-6xl font-bold tracking-tighter">{displayValue}</motion.h1>
          </div>
          <div className="mb-4 h-1 w-full flex-1 rounded-full bg-primary-foreground/20" />
          <div className="flex flex-col items-center text-right">
            <span className="text-4xl font-semibold tracking-tight">{secondaryValue}</span>
            <span className="text-sm font-light text-primary-foreground/80">{secondaryLabel}</span>
          </div>
        </div>
      </div>
    );
  },
);

AnimatedStatsCard.displayName = "AnimatedStatsCard";

export { AnimatedStatsCard };