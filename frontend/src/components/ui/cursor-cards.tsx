import React, { useEffect, useRef, useState } from "react";
import { motion, useMotionTemplate, useMotionValue } from "motion/react";
import { cn } from "../../lib/utils";

type Pointer = { x: number; y: number };
type CardProps = {
  children?: React.ReactNode;
  className?: string;
  radius?: number;
  primaryHue?: string;
  secondaryHue?: string;
  borderColor?: string;
  illuminationColor?: string;
};

const PointerContext = React.createContext<Pointer | null>(null);

export function CursorCardsContainer({ children, className }: { children: React.ReactNode; className?: string }) {
  const [pointer, setPointer] = useState<Pointer | null>(null);
  return (
    <div
      className={cn("relative", className)}
      onPointerMove={(e) => setPointer({ x: e.clientX, y: e.clientY })}
      onPointerLeave={() => setPointer(null)}
    >
      <PointerContext.Provider value={pointer}>{children}</PointerContext.Provider>
    </div>
  );
}

export function CursorCard({
  children,
  className,
  radius = 200,
  primaryHue = "#F87171",
  secondaryHue = "#A00000",
  borderColor = "#E2E8F0",
  illuminationColor = "#A000000D",
}: CardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const pointer = React.useContext(PointerContext);
  const x = useMotionValue(-radius);
  const y = useMotionValue(-radius);

  useEffect(() => {
    const rect = ref.current?.getBoundingClientRect();
    x.set(rect && pointer ? pointer.x - rect.left : -radius);
    y.set(rect && pointer ? pointer.y - rect.top : -radius);
  }, [pointer, radius, x, y]);

  const border = useMotionTemplate`radial-gradient(${radius}px circle at ${x}px ${y}px, ${primaryHue}, ${secondaryHue}, ${borderColor} 100%)`;
  const glow = useMotionTemplate`radial-gradient(${radius}px circle at ${x}px ${y}px, ${illuminationColor}, transparent 100%)`;

  return (
    <div ref={ref} className={cn("relative rounded-xl", className)}>
      <motion.div className="pointer-events-none absolute inset-0 rounded-[inherit]" style={{ background: border }} />
      <div className="absolute inset-px rounded-[inherit] bg-white" />
      <motion.div className="pointer-events-none absolute inset-px rounded-[inherit]" style={{ background: glow }} />
      <div className="relative h-full">{children}</div>
    </div>
  );
}