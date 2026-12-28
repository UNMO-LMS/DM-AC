import { useState, useRef, useEffect } from "react";
import { Cpu } from "lucide-react";

export type MachineChip = {
  id: number;
  name: string;
  code?: string | null;
  machineType?: string | null;
};

const MAX_COMPACT_VISIBLE = 2;

export function AssignedMachinesList({
  machines,
  emptyLabel = "No machines assigned",
  compact = false,
}: {
  machines: MachineChip[];
  emptyLabel?: string;
  compact?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState<"top" | "bottom">("top");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Recalculate if there is enough space above the element
  useEffect(() => {
    if (isOpen && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const spaceAbove = rect.top;
      // Tooltip height is roughly 240px max (paddings, title, items)
      if (spaceAbove < 240) {
        setPosition("bottom");
      } else {
        setPosition("top");
      }
    }
  }, [isOpen]);

  if (!machines.length) {
    return <p className="text-sm text-gray-400">{emptyLabel}</p>;
  }

  if (compact) {
    const visible = machines.slice(0, MAX_COMPACT_VISIBLE);
    const overflow = machines.length - MAX_COMPACT_VISIBLE;

    return (
      <div
        ref={containerRef}
        className="relative inline-block"
      >
        <div
          onClick={(e) => {
            e.stopPropagation();
            setIsOpen(!isOpen);
          }}
          className="flex flex-wrap gap-1.5 items-center cursor-pointer select-none"
        >
          {visible.map((m) => (
            <span
              key={m.id}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-50 text-gray-700 text-[11.5px] font-medium whitespace-nowrap border border-gray-200/80 hover:bg-gray-100 transition-colors duration-150"
              title={[m.machineType, m.code].filter(Boolean).join(" · ") || undefined}
            >
              <Cpu className="w-3 h-3 text-gray-400 shrink-0" />
              <span className="max-w-[96px] truncate">{m.name}</span>
            </span>
          ))}
          {overflow > 0 && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FEF2F2] border border-[#FECACA] text-[#9E0000] text-[11.5px] font-semibold whitespace-nowrap hover:bg-[#FEE2E2] transition-colors duration-150">
              +{overflow} more
            </span>
          )}
        </div>

        {isOpen && (
          <div
            className={`absolute z-30 w-64 bg-white rounded-xl shadow-xl border border-gray-100 p-3 animate-in fade-in duration-200 left-0 ${position === "top"
              ? "bottom-full mb-2 slide-in-from-bottom-2"
              : "top-full mt-2 slide-in-from-top-2"
              }`}
          >
            <div className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 px-1">
              Assigned Machines ({machines.length})
            </div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {machines.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-gray-50 transition-colors duration-150"
                >
                  <div className="p-1 rounded-md bg-gray-100 text-gray-600">
                    <Cpu className="w-3.5 h-3.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-gray-800 truncate">{m.name}</p>
                    {(m.machineType || m.code) && (
                      <p className="text-[10px] text-gray-400 truncate">
                        {[m.machineType, m.code].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      {machines.map((m) => (
        <span
          key={m.id}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gray-100 text-gray-800 text-xs font-semibold hover:bg-gray-200 transition-colors duration-150"
          title={[m.machineType, m.code].filter(Boolean).join(" · ") || undefined}
        >
          <Cpu className="w-3.5 h-3.5 text-gray-500" />
          {m.name}
        </span>
      ))}
    </div>
  );
}
