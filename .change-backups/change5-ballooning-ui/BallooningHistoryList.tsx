import React, { useMemo } from "react";
import type { BallooningHistoryEntry } from "./ballooningTypes";

type Props = {
  entries: BallooningHistoryEntry[];
  selectedVersionId: number | null;
  onSelect: (versionId: number) => void;
  disabled?: boolean;
};

function entryLabel(v: BallooningHistoryEntry): string {
  const title = v.fileName ?? (v.kind === "draft" ? "Draft" : `Report v${v.id}`);
  const meta = [
    v.kind === "draft" ? "Draft" : "Final",
    v.dateLabel,
    v.rowCount != null ? `${v.rowCount} row${v.rowCount === 1 ? "" : "s"}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return `${title} — ${meta}`;
}

export const BallooningHistoryList: React.FC<Props> = ({
  entries,
  selectedVersionId,
  onSelect,
  disabled,
}) => {
  const value = selectedVersionId != null ? String(selectedVersionId) : "";

  const options = useMemo(() => entries, [entries]);

  if (!entries.length) {
    return (
      <p className="px-1 text-xs text-[#756f6b] dark:text-[#a39a95]">No drawings yet.</p>
    );
  }

  return (
    <div data-testid="ballooning-history">
      <label className="sr-only" htmlFor="ballooning-history-select">
        Drawing history
      </label>
      <select
        id="ballooning-history-select"
        disabled={disabled}
        value={value}
        onChange={(e) => {
          const id = Number(e.target.value);
          if (Number.isFinite(id)) onSelect(id);
        }}
        className={[
          "w-full truncate rounded-lg border border-[#e6e1dd] bg-[#f0ebe8] px-3 py-2 text-sm font-medium text-[#1d1b1a]",
          "focus:border-[#A00000] focus:outline-none focus:ring-1 focus:ring-[#A00000]",
          "dark:border-[#332e2c] dark:bg-[#2a2625] dark:text-[#f1ece9]",
          disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
        ].join(" ")}
        aria-label="Drawing history"
      >
        {options.map((v) => (
          <option key={v.id} value={String(v.id)}>
            {entryLabel(v)}
          </option>
        ))}
      </select>
    </div>
  );
};
