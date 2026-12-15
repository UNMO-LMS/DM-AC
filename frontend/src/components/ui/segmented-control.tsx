"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";

export type SegmentedControlTone = "dark" | "blue" | "purple";

export interface SegmentedControlOption<T extends string> {
  value: T;
  label: React.ReactNode;
  /** Short note shown next to the label, such as a discount. */
  badge?: React.ReactNode;
}

export interface SegmentedControlProps<T extends string> extends Omit<
  React.ComponentProps<"div">,
  "onChange" | "defaultValue"
> {
  /** The selected option. */
  value: T;
  /** Called with the option the user picks. */
  onValueChange: (value: T) => void;
  options: SegmentedControlOption<T>[];
  /** Colour of the sliding pill. */
  tone?: SegmentedControlTone;
  /** Locks the control (read-only forms). */
  disabled?: boolean;
}

const PILL_TONE: Record<SegmentedControlTone, string> = {
  dark: "bg-slate-900",
  blue: "bg-blue-700",
  purple: "bg-purple-700",
};

/**
 * A single choice between a few options, with a pill that slides to the
 * selected one. Behaves as a radio group: arrow keys, Home and End move the
 * selection. Give it an `aria-label`.
 */
export function SegmentedControl<T extends string>({
  value,
  onValueChange,
  options,
  tone = "dark",
  disabled = false,
  className,
  ...props
}: SegmentedControlProps<T>) {
  const pillId = React.useId();
  const reduceMotion = useReducedMotion();
  const buttons = React.useRef<(HTMLButtonElement | null)[]>([]);

  function select(index: number) {
    if (disabled) return;
    const option = options[(index + options.length) % options.length];
    onValueChange(option.value);
    buttons.current[options.indexOf(option)]?.focus();
  }

  function onKeyDown(event: React.KeyboardEvent, index: number) {
    const moves: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      Home: 0,
      End: options.length - 1,
    };
    if (event.key in moves) {
      event.preventDefault();
      select(moves[event.key]);
    }
  }

  return (
    <div
      role="radiogroup"
      aria-disabled={disabled || undefined}
      className={cn(
        "inline-flex w-fit max-w-none shrink-0 flex-nowrap rounded-full border border-slate-200 bg-slate-200/70 p-1",
        disabled && "opacity-70",
        className,
      )}
      {...props}
    >
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            ref={(node) => {
              buttons.current[index] = node;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            tabIndex={selected ? 0 : -1}
            onClick={() => onValueChange(option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              "relative inline-flex h-8 shrink-0 select-none items-center justify-center whitespace-nowrap rounded-full px-4 text-center !text-xs !font-normal leading-none transition-colors", // change4-thin-center
              disabled ? "cursor-default" : "cursor-pointer",
              selected
                ? "text-white"
                : "text-slate-500 hover:text-slate-800 disabled:hover:text-slate-500",
            )}
          >
            {selected && (
              <motion.span
                layoutId={pillId}
                transition={
                  reduceMotion
                    ? { duration: 0 }
                    : { type: "spring", bounce: 0.2, duration: 0.4 }
                }
                className={cn("absolute inset-0 rounded-full", PILL_TONE[tone])}
              />
            )}
            <span className="relative flex items-center justify-center gap-1.5 whitespace-nowrap">
              {option.label}
              {option.badge && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-px text-[10px] leading-4",
                    selected ? "bg-white/20" : "bg-slate-900/10 text-slate-800",
                  )}
                >
                  {option.badge}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export default SegmentedControl;