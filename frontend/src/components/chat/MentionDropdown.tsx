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
      className={`absolute bottom-full mb-2 tc-pop tc-scroll w-60 max-w-[calc(100vw-2rem)] bg-white rounded-[10px] shadow-[0_3px_12px_rgba(15,23,42,0.08)] border border-[#E5E7EB] max-h-52 overflow-y-auto p-1 z-50 ${className}`}
    >
      {groups.map((g) => (
        <div key={g.type}>
          <div className="px-2.5 py-1 text-[8px] font-semibold text-[#737B87] uppercase">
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
                className={`w-full h-[34px] flex items-center gap-[9px] px-2.5 rounded-[5px] border-b border-[#F1F2F4] text-left transition-colors ${
                  highlighted ? "bg-[#FFF2F1]" : "hover:bg-[#FFF2F1]"
                }`}
              >
                {item.type === "user" ? (
                  <ChatAvatar
                    name={item.label}
                    src={item.avatarUrl}
                    size="sm"
                    className="[&>:first-child]:!w-[22px] [&>:first-child]:!h-[22px] [&>:first-child]:!text-[9px]"
                  />
                ) : (
                  <span className="w-[22px] h-[22px] shrink-0 rounded-full bg-[#F3F5F8] flex items-center justify-center text-[9px] font-bold text-[#A91B27]">
                    {item.type === "purchase_order" ? "PO" : item.type === "sales_order" ? "SO" : item.type === "job" ? "J" : "Q"}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] leading-[13px] font-semibold text-[#303640] truncate">{item.label}</div>
                  {item.sublabel && (
                    <div className="text-[8px] leading-[10px] text-[#737B87] truncate">{item.sublabel}</div>
                  )}
                </div>
                {item.type === "user" && (
                  <span className="ml-auto shrink-0 text-[9px] font-medium text-[#A91B27]">@{item.label.split(" ")[0]}</span>
                )}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
};
