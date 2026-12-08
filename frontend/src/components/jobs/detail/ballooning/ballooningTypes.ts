export type BallooningWorkspaceMode = "empty" | "running" | "failed" | "done" | "historyRO";

export type RunFeedMessageKind = "default" | "busy" | "ok" | "warn";

export type RunFeedMessageRole = "agent" | "user";

export type RunFeedMessage = {
  id: string;
  role: RunFeedMessageRole;
  text: string;
  sub?: string;
  kind: RunFeedMessageKind;
  /** User attachment chip */
  fileName?: string;
  /** Retry extraction when failed */
  retry?: boolean;
};

export type BallooningHistoryEntry = {
  id: number;
  kind: "draft" | "final";
  fileName: string | null;
  dateLabel: string;
  rowCount?: number;
  status?: "draft" | "final";
};

export type BallooningQuickAction = "attach" | "rerun" | "download" | "new_drawing";
