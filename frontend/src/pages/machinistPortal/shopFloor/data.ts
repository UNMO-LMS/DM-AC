import type { Status, StatusHint } from "./types";

export const APP_SUBTITLE = "Workcenter Shop Floor Interface";
export const COPYRIGHT = "© Ampracore Systems";
export const UPDATED_LABEL = "Updated just now";
export const PIN_LENGTH = 4;

export const VIEW_TEXT = {
  machines: {
    noun: "machine",
    nounTitle: "Machine",
    plural: "Workcenters",
  },
  processes: {
    noun: "process",
    nounTitle: "Process",
    plural: "Processes",
  },
} as const;

export const STATUS_LABEL: Record<Status, string> = {
  running: "Running",
  waiting: "Waiting First-Off",
  pending: "Pending Setup",
  available: "Available",
  down: "Down",
};

export const BADGE_LABEL: Record<Status, string> = {
  running: "Running",
  waiting: "Waiting for First-Off",
  pending: "Pending Setup",
  available: "Available",
  down: "Idle / Down",
};

export function badgeLabelFor(status: Status, statusHint?: StatusHint): string {
  if (status === "waiting" && statusHint === "paused") return "Paused";
  if (status === "waiting" && statusHint === "first_off") return BADGE_LABEL.waiting;
  if (status === "pending" && statusHint === "queued") return "Queued";
  return BADGE_LABEL[status];
}

export const STATUS_ORDER: Status[] = ["running", "waiting", "pending", "available", "down"];
