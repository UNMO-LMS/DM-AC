import React from "react";

export type BallooningTab = "attachment" | "ballooning" | "measurements";

type Props = {
  tab: BallooningTab;
  onTab: (t: BallooningTab) => void;
};

export const BallooningTabBar: React.FC<Props> = ({ tab, onTab }) => {
  const btn = (id: BallooningTab, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === id}
      onClick={() => onTab(id)}
      className={[
        "border-0 bg-transparent px-3.5 py-2 text-sm transition-colors duration-200 hover:text-[#1d1b1a]",
        tab === id
          ? "border-b-2 border-[#A00000] font-semibold text-[#1d1b1a] dark:text-[#f1ece9]"
          : "border-b-2 border-transparent text-[#756f6b] dark:text-[#a39a95]",
      ].join(" ")}
    >
      {label}
    </button>
  );

  return (
    <div
      className="flex gap-1 border-b border-[#e6e1dd] px-4 pt-2 dark:border-[#332e2c]"
      role="tablist"
      data-testid="ballooning-tabs"
    >
      {btn("attachment", "Attachment")}
      {btn("ballooning", "Ballooning")}
      {btn("measurements", "Measurements")}
    </div>
  );
};