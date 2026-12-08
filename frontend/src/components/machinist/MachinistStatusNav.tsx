import React from "react";
import type { MachinistStatusCounts, MachinistStatusTab } from "../../types/machinist.types";

const TABS: { key: MachinistStatusTab; label: string; countKey: keyof MachinistStatusCounts }[] = [
  { key: "ready", label: "Ready", countKey: "ready" },
  { key: "running", label: "Running", countKey: "running" },
  { key: "pending", label: "Pending", countKey: "pending" },
  { key: "complete", label: "Complete", countKey: "complete" },
];

interface Props {
  active: MachinistStatusTab;
  counts: MachinistStatusCounts;
  onChange: (tab: MachinistStatusTab) => void;
}

export const MachinistStatusNav: React.FC<Props> = ({ active, counts, onChange }) => (
  <nav className="w-full lg:w-[260px] shrink-0 bg-[#1e293b] text-white flex flex-col">
    <div className="p-4 border-b border-white/10">
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Job Status</p>
    </div>
    <div className="p-3 space-y-1 flex-1">
      <button
        type="button"
        onClick={() => onChange("all")}
        className={`w-full text-left px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
          active === "all" ? "bg-gradient-to-r from-blue-600 to-blue-700" : "hover:bg-white/10"
        }`}
      >
        All Jobs
      </button>
      {TABS.map((tab) => (
        <button
          key={tab.key}
          type="button"
          onClick={() => onChange(tab.key)}
          className={`w-full flex items-center justify-between px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
            active === tab.key ? "bg-gradient-to-r from-blue-600 to-blue-700" : "hover:bg-white/10"
          }`}
        >
          <span>{tab.label}</span>
          <span className="text-xs bg-white/20 px-2 py-0.5 rounded-full">{counts[tab.countKey]}</span>
        </button>
      ))}
    </div>
  </nav>
);
