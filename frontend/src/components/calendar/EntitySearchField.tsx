import React, { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { MentionDropdown } from "../chat/MentionDropdown";
import { useEntitySearch } from "../../hooks/useEntitySearch";
import type { MentionResult } from "../../types/chat.types";

interface EntitySearchFieldProps {
  label: string;
  placeholder?: string;
  allowedTypes?: ("user" | "purchase_order")[];
  value: MentionResult | null;
  onChange: (item: MentionResult | null) => void;
  icon?: React.ReactNode;
}

export const EntitySearchField: React.FC<EntitySearchFieldProps> = ({
  label,
  placeholder = "Search…",
  allowedTypes = ["user"],
  value,
  onChange,
  icon,
}) => {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const { results, debouncedSearch, sectionLabel } = useEntitySearch(allowedTypes);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleInput = (v: string) => {
    setQuery(v);
    setOpen(true);
    setHighlighted(0);
    debouncedSearch(v);
  };

  const select = (item: MentionResult) => {
    onChange(item);
    setQuery("");
    setOpen(false);
  };

  return (
    <div className="flex items-start gap-3 mb-5">
      {icon && (
        <div className="w-9 h-9 rounded-full bg-[#FCEAEA] flex items-center justify-center text-[#A00000] mt-0.5 shrink-0">
          {icon}
        </div>
      )}
      <div className="flex-1 relative" ref={wrapRef}>
        <label className="text-xs font-medium text-[#6B7280] mb-1 block">{label}</label>
        {value ? (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-[#E8E8EA] bg-[#FAFAFA]">
            <span className="text-sm font-medium text-[#1A1A1A] flex-1 truncate">{value.label}</span>
            {value.sublabel && <span className="text-xs text-[#6B7280] truncate">{value.sublabel}</span>}
            <button type="button" onClick={() => onChange(null)} className="p-1 rounded hover:bg-gray-200">
              <X className="w-3.5 h-3.5 text-gray-500" />
            </button>
          </div>
        ) : (
          <>
            <input
              type="text"
              value={query}
              onChange={(e) => handleInput(e.target.value)}
              onFocus={() => query && setOpen(true)}
              placeholder={placeholder}
              className="w-full rounded-lg border border-[#E8E8EA] px-3 py-2 text-sm outline-none focus:border-[#A00000]"
            />
            {open && results.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 z-50">
                <MentionDropdown
                  results={results}
                  highlightedIndex={highlighted}
                  onSelect={select}
                  sectionLabel={sectionLabel}
                  className="relative bottom-auto mb-0 w-full max-h-48"
                />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
