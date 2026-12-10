import {
  useCallback,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

export type ColorFillOrigin = "mouse" | "bottom-left" | "bottom-right" | "top-left" | "top-right" | "center";
export type ColorFillTrigger = "hover" | "click" | "manual";

export interface ColorFillCardProps extends HTMLAttributes<HTMLDivElement> {
  children?: ReactNode;
  title?: string;
  description?: string;
  icon?: ReactNode;
  baseColor?: string;
  fillColor?: string;
  textColor?: string;
  fillTextColor?: string;
  secondaryTextColor?: string;
  fillSecondaryTextColor?: string;
  borderColor?: string;
  fillBorderColor?: string;
  glowColor?: string;
  glow?: boolean;
  duration?: number;
  easing?: string;
  origin?: ColorFillOrigin;
  lift?: number;
  trigger?: ColorFillTrigger;
  isFilled?: boolean;
  onFillChange?: (filled: boolean) => void;
  /** Extra class for the inner content wrapper. */
  contentClassName?: string;
  className?: string;
  style?: CSSProperties;
}

const FIXED_ORIGINS: Record<Exclude<ColorFillOrigin, "mouse">, string> = {
  "bottom-left": "0% 100%",
  "bottom-right": "100% 100%",
  "top-left": "0% 0%",
  "top-right": "100% 0%",
  center: "50% 50%",
};

export function ColorFillCard({
  children,
  title,
  description,
  icon,
  baseColor = "#080808",
  fillColor = "#ffffff",
  textColor = "#ffffff",
  fillTextColor = "#000000",
  secondaryTextColor = "#a1a1aa",
  fillSecondaryTextColor = "#18181b",
  borderColor = "rgba(255, 255, 255, 0.12)",
  fillBorderColor = "transparent",
  glowColor = "transparent",
  glow = false,
  duration = 2200,
  easing = "cubic-bezier(0.22, 1, 0.36, 1)",
  origin = "bottom-left",
  lift = -4,
  trigger = "hover",
  isFilled: controlledFilled,
  onFillChange,
  contentClassName,
  className,
  style,
  onMouseEnter,
  onMouseMove,
  onMouseLeave,
  onClick,
  ...restProps
}: ColorFillCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [internalFilled, setInternalFilled] = useState(false);
  const [mouseOrigin, setMouseOrigin] = useState({ x: 0, y: 100 });

  const isFilled = controlledFilled !== undefined ? controlledFilled : internalFilled;

  const trackMouse = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      if (origin !== "mouse" || !cardRef.current) return;
      const rect = cardRef.current.getBoundingClientRect();
      setMouseOrigin({
        x: Math.round(((e.clientX - rect.left) / rect.width) * 100),
        y: Math.round(((e.clientY - rect.top) / rect.height) * 100),
      });
    },
    [origin],
  );

  const setFilled = (next: boolean) => {
    setInternalFilled(next);
    onFillChange?.(next);
  };

  const originStr = origin === "mouse" ? `${mouseOrigin.x}% ${mouseOrigin.y}%` : FIXED_ORIGINS[origin];
  const colorTransition = `color ${duration}ms ${easing}`;

  return (
    <div
      ref={cardRef}
      tabIndex={0}
      role={trigger === "click" ? "button" : "region"}
      aria-pressed={trigger === "click" ? isFilled : undefined}
      {...restProps}
      onMouseEnter={(e) => {
        trackMouse(e);
        if (trigger === "hover") setFilled(true);
        onMouseEnter?.(e);
      }}
      onMouseMove={(e) => {
        if (!isFilled) trackMouse(e);
        onMouseMove?.(e);
      }}
      onMouseLeave={(e) => {
        if (trigger === "hover") setFilled(false);
        onMouseLeave?.(e);
      }}
      onClick={(e) => {
        if (trigger === "click") {
          if (!isFilled) trackMouse(e);
          setFilled(!isFilled);
        }
        onClick?.(e);
      }}
      data-filled={isFilled ? "true" : "false"}
      className={cn(
        "relative overflow-hidden box-border rounded-[18px] p-7 cursor-pointer outline-none select-none isolate transition-all duration-500 motion-reduce:transition-none",
        className,
      )}
      style={{
        backgroundColor: baseColor,
        borderWidth: "1px",
        borderStyle: "solid",
        borderColor: isFilled ? fillBorderColor : borderColor,
        transform: isFilled ? `translateY(${lift}px)` : "translateY(0)",
        boxShadow: isFilled && glow ? `0 16px 40px -10px ${glowColor}, 0 0 24px -4px ${glowColor}` : "none",
        ...style,
      }}
    >
      {/* Radial flood overlay */}
      <div
        className="pointer-events-none absolute inset-0 z-[1] rounded-[inherit] will-change-[clip-path] motion-reduce:transition-none"
        style={{
          background: fillColor,
          clipPath: isFilled ? `circle(142% at ${originStr})` : `circle(0% at ${originStr})`,
          transition: `clip-path ${duration}ms ${easing}`,
        }}
        aria-hidden="true"
      />

      {/* Card content */}
      <div
        className={cn("relative z-[2] flex flex-col", contentClassName)}
        style={{ color: isFilled ? fillTextColor : textColor, transition: colorTransition }}
      >
        {icon ? (
          <div
            className="mb-3.5 inline-flex items-center text-xl"
            style={{ color: isFilled ? fillTextColor : textColor, transition: colorTransition }}
          >
            {icon}
          </div>
        ) : null}
        {title ? (
          <h3
            className="m-0 mb-2.5 font-bold text-base leading-snug tracking-tight"
            style={{ color: isFilled ? fillTextColor : textColor, transition: colorTransition }}
          >
            {title}
          </h3>
        ) : null}
        {description ? (
          <p
            className="m-0 text-[13.5px] leading-relaxed"
            style={{ color: isFilled ? fillSecondaryTextColor : secondaryTextColor, transition: colorTransition }}
          >
            {description}
          </p>
        ) : null}
        {children}
      </div>
    </div>
  );
}

export default ColorFillCard;