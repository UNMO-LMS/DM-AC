import React from "react";

export type BallooningDrawingMode = "select" | "link" | "add";

type Props = {
  mode: BallooningDrawingMode;
  onMode: (m: BallooningDrawingMode) => void;
  disabled?: boolean;
  /** When true, disabled state is because the version is finalized (not extraction, etc.). */
  toolsLockedFinalized?: boolean;
  needsRerunCount: number;
  pendingCount: number;
  onRerun: () => void;
  onOpenPending: () => void;
  rerunBusy?: boolean;
};

export const BallooningLinkToolbar: React.FC<Props> = ({
  mode,
  onMode,
  disabled,
  toolsLockedFinalized,
  needsRerunCount,
  pendingCount,
  onRerun,
  onOpenPending,
  rerunBusy,
}) => {
  const btn = (id: BallooningDrawingMode, label: string) => (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onMode(id)}
      className={[
        "rounded-lg border px-2.5 py-1.5 text-xs font-semibold disabled:opacity-40",
        mode === id
          ? "border-[#A00000] bg-[#A00000] text-white"
          : "border-[#e6e1dd] bg-white text-[#1d1b1a] dark:border-[#332e2c] dark:bg-[#1f1c1b] dark:text-[#f1ece9]",
      ].join(" ")}
    >
      {label}
    </button>
  );

  return (
    <div
      className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-[#e6e1dd] bg-[#faf8f7] px-3 py-2 dark:border-[#332e2c] dark:bg-[#1a1716]"
      data-testid="ballooning-link-toolbar"
    >
      <span className="text-[11px] font-semibold uppercase tracking-wide text-[#756f6b]">Tools</span>
      {btn("select", "Select")}
      {btn("link", "Link measurement")}
      {btn("add", "Add balloon")}
      <span className="min-w-[8px] flex-1" />
      {needsRerunCount > 0 ? (
        <button
          type="button"
          disabled={disabled || rerunBusy}
          onClick={onRerun}
          className="rounded-lg border border-amber-600 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 disabled:opacity-40 dark:bg-amber-950/40 dark:text-amber-100"
        >
          Re-run measurements ({needsRerunCount})
        </button>
      ) : null}
      {pendingCount > 0 ? (
        <button
          type="button"
          onClick={onOpenPending}
          className="rounded-lg border border-[#A00000] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#A00000] dark:bg-[#1f1c1b]"
        >
          Update measurements ({pendingCount})
        </button>
      ) : null}
      {disabled && toolsLockedFinalized ? (
        <span className="w-full text-[11px] font-medium text-[#756f6b] dark:text-[#a39a95]">
          Tools locked — this report was finalized when you downloaded the inspection PDF. Start{" "}
          <span className="font-semibold text-[#1d1b1a] dark:text-[#f1ece9]">New drawing</span> to edit
          balloons.
        </span>
      ) : null}
      {!disabled && mode !== "select" ? (
        <span className="w-full text-[11px] font-medium text-[#A00000] dark:text-[#e08080]">
          {mode === "link"
            ? "Link mode: click a balloon to select it, then drag a box around its dimension."
            : "Add mode: drag a box around a missed dimension on the drawing."}
        </span>
      ) : null}
    </div>
  );
};
