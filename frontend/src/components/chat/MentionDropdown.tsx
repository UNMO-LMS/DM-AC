import React, { useEffect, useRef } from "react";
import { groupMentionResults } from "../../hooks/useMentionSearch";
import { ChatAvatar } from "./ChatAvatar";
import type { MentionResult } from "../../types/chat.types";

interface Props {
  results: MentionResult[];
  highlightedIndex: number;
  onSelect: (item: MentionResult) => void;
  sectionLabel: (type: string) => string;
  className?: string;
}

export const MentionDropdown: React.FC<Props> = ({
  results,
  highlightedIndex,
  onSelect,
  sectionLabel,
  className = "",
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const groups = groupMentionResults(results);

  useEffect(() => {
    const el = ref.current?.querySelector("[data-highlighted=true]");
    el?.scrollIntoView({ block: "nearest" });
  }, [highlightedIndex]);

  if (!results.length) return null;

  let flatIndex = 0;

  return (
    <div
      ref={ref}
      className={`absolute bottom-full mb-2 w-72 bg-white rounded-xl shadow-[0_4px_16px_rgba(0,0,0,0.12)] border border-[#EEEEEF] max-h-72 overflow-y-auto py-1 z-50 ${className}`}
    >
      {groups.map((g) => (
        <div key={g.type}>
          <div className="px-3 py-1.5 text-xs font-semibold text-[#6B7280] uppercase tracking-wide">
            {sectionLabel(g.type)}
          </div>
          {g.items.map((item) => {
            const idx = flatIndex++;
            const highlighted = idx === highlightedIndex;
            return (
              <button
                key={`${item.type}-${item.id}`}
                type="button"
                data-highlighted={highlighted}
                onClick={() => onSelect(item)}
                className={`w-full flex items-center gap-2 px-3 py-2 text-left transition-colors ${
                  highlighted ? "bg-[#FCEAEA]" : "hover:bg-[#FCEAEA]"
                }`}
              >
                {item.type === "user" ? (
                  <ChatAvatar name={item.label} src={item.avatarUrl} size="sm" />
                ) : (
                  <span className="w-8 h-8 rounded-full bg-[#F7F7F8] flex items-center justify-center text-xs font-bold text-[#A00000]">
                    {item.type === "purchase_order" ? "PO" : item.type === "sales_order" ? "SO" : item.type === "job" ? "J" : "Q"}
                  </span>
                )}
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#1A1A1A] truncate">{item.label}</div>
                  {item.sublabel && (
                    <div className="text-xs text-[#6B7280] truncate">{item.sublabel}</div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
};
