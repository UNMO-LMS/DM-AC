import React from "react";
import { FileImage, FileText } from "lucide-react";
import type { BallooningHistoryEntry } from "./ballooningTypes";

// change5: history as compact file cards (thumbnail, filename, meta, trailing file icon)

type Props = {
  entries: BallooningHistoryEntry[];
  selectedVersionId: number | null;
  onSelect: (versionId: number) => void;
  disabled?: boolean;
};

function entryTitle(v: BallooningHistoryEntry): string {
  return v.fileName ?? (v.kind === "draft" ? "Draft" : `Report v${v.id}`);
}

function entryMeta(v: BallooningHistoryEntry, active: boolean): string {
  const parts = [
    active ? "Preview active" : v.kind === "draft" ? "Draft" : "Final",
    v.dateLabel,
    v.rowCount != null ? `${v.rowCount} row${v.rowCount === 1 ? "" : "s"}` : null,
  ];
  return parts.filter(Boolean).join(" \u00b7 ");
}

export const BallooningHistoryList: React.FC<Props> = ({ entries, selectedVersionId, onSelect, disabled }) => {
  if (!entries.length) {
    return <p className="text-[10px] text-[#858585]">No drawings yet.</p>;
  }

  return (
    <div
      className="flex max-h-[150px] flex-col gap-1.5 overflow-y-auto"
      data-testid="ballooning-history"
      role="listbox"
      aria-label="Drawing history"
    >
      {entries.map((v) => {
        const active = selectedVersionId === v.id;
        return (
          <button
            key={v.id}
            type="button"
            role="option"
            aria-selected={active}
            disabled={disabled}
            onClick={() => onSelect(v.id)}
            title={entryTitle(v)}
            className={[
              "flex w-full items-center gap-2 ui-fade-up rounded-lg p-2 text-left transition-colors",
              active ? "bg-[#F4F5F6]" : "bg-white hover:bg-[#F4F5F6]",
              disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
              "focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A30D19]",
            ].join(" ")}
          >
            <span className="grid h-[34px] w-[38px] shrink-0 place-items-center rounded border border-[#E5E7EB] bg-white text-[#858585]">
              <FileImage className="h-[18px] w-[18px]" strokeWidth={1.7} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[10px] font-semibold text-[#202124]">{entryTitle(v)}</span>
              <span className="block truncate text-[9px] text-[#858585]">{entryMeta(v, active)}</span>
            </span>
            <FileText className="h-[11px] w-[11px] shrink-0 text-[#A30D19]" strokeWidth={1.8} aria-hidden />
          </button>
        );
      })}
    </div>
  );
};
