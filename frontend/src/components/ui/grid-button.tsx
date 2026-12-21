import type { ReactNode } from "react";
import { Plus } from "lucide-react";
import { DotmSquare11 } from "@/components/ui/dotm-square-11";

export default function GridButton({ children }: { children?: ReactNode }) {
  return (
    <button
      type="button"
      className="flex items-center justify-center gap-1 rounded border border-gray-300/40 bg-white/5 p-1 transition-all duration-75 active:translate-y-0.5 active:scale-[0.98]"
    >
      <GridBox />
      {children}
    </button>
  );
}

export function GridBox() {
  return (
    <span className="relative flex size-9 shrink-0 items-center justify-center rounded-md bg-white">
      <DotmSquare11 dotSize={2} cellPadding={1} className="absolute text-[#A00000]/70" boxSize={32} />
      <Plus className="relative size-5 text-[#A00000]" strokeWidth={2.5} />
    </span>
  );
}
