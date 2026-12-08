import React from "react";

/** Pending = yellow, Halted/blocked = red, Completed = green */
const STYLES: Record<string, string> = {
  pending: "bg-yellow-50 text-yellow-800 border border-yellow-300",
  scheduled: "bg-yellow-50 text-yellow-800 border border-yellow-300",
  setup_pending: "bg-yellow-50 text-yellow-800 border border-yellow-300",
  setup_ready: "bg-[#DBEAFE] text-[#1D4ED8] border border-blue-200",
  running: "bg-sky-50 text-sky-800 border border-sky-200",
  paused: "bg-red-50 text-red-700 border border-red-300",
  halted: "bg-red-50 text-red-700 border border-red-300",
  blocked: "bg-red-50 text-red-700 border border-red-300",
  completed: "bg-emerald-50 text-emerald-700 border border-emerald-300",
  cancelled: "bg-[#FEE2E2] text-[#B91C1C] border border-red-200",
};

interface Props {
  status?: string;
  displayStatus?: string;
}

export const SchedulingStatusPill: React.FC<Props> = ({ status, displayStatus }) => {
  const key = (status || "pending").toLowerCase();
  const displayLower = String(displayStatus || "").toLowerCase();
  const label =
    displayStatus === "Setup Complete"
      ? "Ready / Waiting for Labor"
      : displayStatus ||
        (key === "setup_ready"
          ? "Ready / Waiting for Labor"
          : key === "running"
            ? "Runtime Running"
            : key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, " "));

  const isHalted =
    displayLower.includes("halt") ||
    displayLower.includes("block") ||
    key === "paused" ||
    key === "halted" ||
    key === "blocked";
  const isCompleted =
    key === "completed" || displayLower.includes("completed");
  const isPending =
    !isHalted &&
    !isCompleted &&
    (key === "pending" ||
      key === "scheduled" ||
      key === "setup_pending" ||
      displayLower.includes("pending") ||
      displayLower.includes("queue"));

  const style = label.includes("Waiting for Labor")
    ? "bg-yellow-50 text-yellow-900 border border-yellow-300 font-bold"
    : isHalted
      ? STYLES.halted
      : isCompleted
        ? STYLES.completed
        : isPending
          ? STYLES.pending
          : STYLES[key] || STYLES.pending;

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${style}`}>
      {label}
    </span>
  );
};
