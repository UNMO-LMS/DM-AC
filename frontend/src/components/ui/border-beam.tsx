import { useEffect, useRef, type CSSProperties } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

interface BorderBeamProps {
  lightWidth?: number;
  duration?: number;
  lightColor?: string;
  borderWidth?: number;
  className?: string;
}

export function BorderBeam({
  lightWidth = 200,
  duration = 10,
  lightColor = "#FAFAFA",
  borderWidth = 1,
  className,
}: BorderBeamProps) {
  const pathRef = useRef<HTMLDivElement>(null);

  // ResizeObserver: the card height changes when it collapses or gets new fields
  useEffect(() => {
    const div = pathRef.current;
    if (!div) return;
    const updatePath = () =>
      div.style.setProperty(
        "--path",
        `path("M 0 0 H ${div.offsetWidth} V ${div.offsetHeight} H 0 V 0")`,
      );
    const observer = new ResizeObserver(updatePath);
    observer.observe(div);
    updatePath();
    return () => observer.disconnect();
  }, []);

  return (
    <div
      aria-hidden
      style={{ "--border-width": `${borderWidth}px` } as CSSProperties}
      ref={pathRef}
      className={cn(
        "pointer-events-none absolute inset-0 z-0 h-full w-full rounded-[inherit]",
        "border-transparent after:absolute after:inset-[var(--border-width)] after:rounded-[inherit] after:content-['']",
        "border-[length:var(--border-width)] ![mask-clip:padding-box,border-box]",
        "![mask-composite:intersect] [mask:linear-gradient(transparent,transparent),linear-gradient(red,red)]",
        className,
      )}
    >
      <motion.div
        className="absolute aspect-square bg-[radial-gradient(ellipse_at_center,var(--light-color),transparent,transparent)]"
        style={
          {
            "--light-color": lightColor,
            width: `${lightWidth}px`,
            offsetPath: "var(--path)",
          } as CSSProperties
        }
        animate={{ offsetDistance: ["0%", "100%"] }}
        transition={{ duration, repeat: Infinity, ease: "linear" }}
      />
    </div>
  );
}
