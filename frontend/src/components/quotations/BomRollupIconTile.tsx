import { useRef } from "react";
import { cn } from "@/lib/utils";
import { ColorFillCard } from "@/components/ui/color-fill-card";
import { AnimatedCountValue } from "@/components/ui/animated-count-value";
import { ClipboardCheckIcon } from "@/components/ui/animated-icons/ClipboardCheckIcon";
import { CalendarClockIcon } from "@/components/ui/animated-icons/CalendarClockIcon";
import { LaptopMinimalCheckIcon } from "@/components/ui/animated-icons/LaptopMinimalCheckIcon";
import { PoundSterlingIcon } from "@/components/ui/animated-icons/PoundSterlingIcon";
import { TimerIcon } from "@/components/ui/animated-icons/TimerIcon";

type IconHandle = { startAnimation: () => void; stopAnimation: () => void };
export type BomRollupIconKind = "operation" | "setup" | "runtime" | "time" | "cost";

interface BomRollupIconTileProps {
  label: string;
  value: string;
  icon?: BomRollupIconKind;
  emphasize?: boolean;
}

/** Dark red, but see-through: reads as a tinted glass layer over the card. */
const FILL = "rgba(128, 0, 0, 0.78)";

/**
 * Summary card (bottom of BOM & Routing), styled after AnimatedStatsCard:
 * dot pattern, round icon bubble, value counts up on first view.
 * Hover: translucent dark-red flood from bottom-left, white text, icon animates.
 */
export function BomRollupIconTile({ label, value, icon, emphasize }: BomRollupIconTileProps) {
  const iconRef = useRef<IconHandle>(null);
  const iconClass = "q-bom-routing-overlay__rollup-icon";

  const iconNode =
    icon === "operation" ? (
      <ClipboardCheckIcon ref={iconRef} size={18} className={iconClass} aria-hidden />
    ) : icon === "setup" ? (
      <CalendarClockIcon ref={iconRef} size={18} className={iconClass} aria-hidden />
    ) : icon === "runtime" ? (
      <LaptopMinimalCheckIcon ref={iconRef} size={18} className={iconClass} aria-hidden />
    ) : icon === "time" ? (
      <TimerIcon ref={iconRef} size={18} className={iconClass} aria-hidden />
    ) : icon === "cost" ? (
      <PoundSterlingIcon ref={iconRef} size={18} className={iconClass} aria-hidden />
    ) : null;

  return (
    <ColorFillCard
      className={cn(
        "q-bom-routing-overlay__rollup-tile q-bom-routing-overlay__rollup-tile--icon q-bom-routing-overlay__rollup-tile--fill q-bom-routing-overlay__rollup-tile--stats",
        emphasize && "q-bom-routing-overlay__rollup-tile--emph",
      )}
      contentClassName="q-bom-routing-overlay__rollup-tile-content"
      baseColor="#ffffff"
      fillColor={FILL}
      textColor="inherit"
      fillTextColor="#ffffff"
      borderColor="#e5e7eb"
      fillBorderColor="rgba(128, 0, 0, 0.55)"
      glow
      glowColor="rgba(128, 0, 0, 0.25)"
      origin="bottom-left"
      duration={700}
      lift={-3}
      aria-label={`${label}: ${value}`}
      onMouseEnter={() => iconRef.current?.startAnimation()}
      onMouseLeave={() => iconRef.current?.stopAnimation()}
      onFocus={() => iconRef.current?.startAnimation()}
      onBlur={() => iconRef.current?.stopAnimation()}
    >
      <div className="q-bom-routing-overlay__rollup-tile-top">
        <span className="q-bom-routing-overlay__rollup-label">{label}</span>
        {iconNode ? <span className="q-bom-routing-overlay__rollup-icon-bubble">{iconNode}</span> : null}
      </div>
      <div className="q-bom-routing-overlay__rollup-tile-bottom">
        <AnimatedCountValue value={value} className="q-bom-routing-overlay__rollup-value" />
        <span className="q-bom-routing-overlay__rollup-line" aria-hidden />
      </div>
    </ColorFillCard>
  );
}

export default BomRollupIconTile;