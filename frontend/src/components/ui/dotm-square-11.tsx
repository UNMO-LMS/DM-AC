import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

type Props = { dotSize?: number; cellPadding?: number; boxSize?: number; className?: string };

const COUNT = 7;

export function DotmSquare11({ dotSize = 2, cellPadding = 1, boxSize = 21, className }: Props) {
  const reduced = useReducedMotion();
  const cell = (boxSize - cellPadding * 2) / COUNT;
  return (
    <svg
      aria-hidden="true"
      className={cn(className)}
      width={boxSize}
      height={boxSize}
      viewBox={`0 0 ${boxSize} ${boxSize}`}
      shapeRendering="geometricPrecision"
    >
      {Array.from({ length: COUNT * COUNT }, (_, i) => {
        const col = i % COUNT;
        const row = Math.floor(i / COUNT);
        const ring = Math.abs(col - 3) + Math.abs(row - 3);
        return (
          <motion.circle
            key={i}
            cx={cellPadding + cell * (col + 0.5)}
            cy={cellPadding + cell * (row + 0.5)}
            r={dotSize / 2}
            fill="currentColor"
            animate={reduced ? undefined : { opacity: [0.25, 1, 0.25] }}
            transition={{ duration: 2.8, delay: ring * 0.3, repeat: Infinity, ease: "easeInOut" }}
          />
        );
      })}
    </svg>
  );
}