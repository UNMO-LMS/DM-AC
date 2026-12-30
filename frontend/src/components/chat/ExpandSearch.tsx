import React, { useEffect, useRef } from "react";
import { Search, X } from "lucide-react";

/** Header search: an icon that grows leftwards into a pill. null means closed. */
export const ExpandSearch: React.FC<{ query: string | null; onChange: (q: string | null) => void }> = ({ query, onChange }) => {
  const open = query !== null;
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) input.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (query !== "") return;
    const outside = (e: MouseEvent) => !box.current?.contains(e.target as Node) && onChange(null);
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [query, onChange]);

  return (
    <div ref={box} className={`tc-xsearch${open ? " is-open" : ""}`}>
      <input
        ref={input}
        value={query ?? ""}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onChange(null)}
        placeholder="Search in this chat"
        aria-label="Search in this chat"
        disabled={!open}
      />
      <button type="button" onClick={() => onChange(open ? null : "")} aria-label={open ? "Close search" : "Search messages"} title={open ? "Close search" : "Search messages"}>
        {open ? <X className="w-[15px] h-[15px]" strokeWidth={1.8} /> : <Search className="w-[15px] h-[15px]" strokeWidth={1.8} />}
      </button>
    </div>
  );
};
