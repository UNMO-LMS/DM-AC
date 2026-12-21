import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

type Props = { dotSize?: number; cellPadding?: number; boxSize?: number; className?: string };

export function DotmSquare11({ dotSize = 2, cellPadding = 1, boxSize = 21, className }: Props) {
  const reduced = useReducedMotion();
  return (
    <span
      aria-hidden="true"
      className={cn("grid grid-cols-5 place-items-center", className)}
      style={{ width: boxSize, height: boxSize, padding: cellPadding }}
    >
      {Array.from({ length: 25 }, (_, i) => {
        const ring = Math.abs((i % 5) - 2) + Math.abs(Math.floor(i / 5) - 2);
        return (
          <motion.span
            key={i}
            className="rounded-full bg-current"
            style={{ width: dotSize, height: dotSize }}
            animate={reduced ? undefined : { opacity: [0.25, 1, 0.25] }}
            transition={{ duration: 2.8, delay: ring * 0.3, repeat: Infinity, ease: "easeInOut" }}
          />
        );
      })}
    </span>
  );
}