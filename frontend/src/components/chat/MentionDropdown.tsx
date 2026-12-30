import React, { useEffect, useRef } from "react";
import { groupMentionResults } from "../../hooks/useMentionSearch";
import { ChatAvatar } from "./ChatAvatar";
import { Users } from "lucide-react";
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
      className={`absolute bottom-full mb-2 tc-pop tc-scroll w-60 max-w-[calc(100vw-2rem)] bg-white rounded-[10px] shadow-[0_3px_12px_rgba(15,23,42,0.08)] border border-[var(--tc-border)] max-h-52 overflow-y-auto p-1 z-50 ${className}`}
    >
      {groups.map((g) => (
        <div key={g.type}>
          <div className="px-2.5 py-1 text-[length:var(--tc-text-meta)] font-semibold text-[var(--tc-muted)] uppercase">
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
                className={`w-full h-[34px] flex items-center gap-[9px] px-2.5 rounded-[5px] border-b border-[var(--tc-divider)] text-left transition-colors ${
                  highlighted ? "bg-[var(--tc-primary-soft)]" : "hover:bg-[var(--tc-primary-soft)]"
                }`}
              >
                {item.id === "all" ? (
                  <span className="w-[22px] h-[22px] shrink-0 rounded-full bg-[var(--tc-input)] flex items-center justify-center text-[var(--tc-primary)]">
                    <Users className="w-3 h-3" />
                  </span>
                ) : item.type === "user" ? (
                  <ChatAvatar
                    name={item.label}
                    src={item.avatarUrl}
                    size="sm"
                    className="[&>:first-child]:!w-[22px] [&>:first-child]:!h-[22px] [&>:first-child]:!text-[length:var(--tc-text-meta)]"
                  />
                ) : (
                  <span className="w-[22px] h-[22px] shrink-0 rounded-full bg-[var(--tc-input)] flex items-center justify-center text-[length:var(--tc-text-meta)] font-bold text-[var(--tc-primary)]">
                    {item.type === "purchase_order" ? "PO" : item.type === "sales_order" ? "SO" : item.type === "job" ? "J" : "Q"}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[length:var(--tc-text-small)] leading-[13px] font-semibold text-[var(--tc-text)] truncate">{item.label}</div>
                  {item.sublabel && (
                    <div className="text-[length:var(--tc-text-meta)] leading-[10px] text-[var(--tc-muted)] truncate">{item.sublabel}</div>
                  )}
                </div>
                {item.type === "user" && (
                  <span className="ml-auto shrink-0 text-[length:var(--tc-text-meta)] font-medium text-[var(--tc-primary)]">@{item.label.split(" ")[0]}</span>
                )}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
};
