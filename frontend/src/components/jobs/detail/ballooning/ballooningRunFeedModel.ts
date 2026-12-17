import type {
  DimensionalExtractionRun,
  DimensionalPlanRow,
} from "../../../../api/jobDimensionalInspectionApi";
import { versionHasPrintedBalloons } from "../../../../lib/dimensionalBalloonDetect";
import type { RunFeedMessage } from "./ballooningTypes";

function needsReviewCount(rows: DimensionalPlanRow[]): number {
  return rows.filter((r) => r.confidence === "low").length;
}

export function extractionErrorMessage(run: DimensionalExtractionRun | null): string | null {
  if (!run || run.status !== "failed") return null;
  const log = run.logJson;
  if (log && typeof log.error === "string") return log.error;
  return "Extraction failed";
}

/** @deprecated use extractionErrorMessage */
export const extractionRunErrorMessage = extractionErrorMessage;

export function isExtractionActive(run: DimensionalExtractionRun | null | undefined): boolean {
  return run?.status === "pending" || run?.status === "running";
}

function agent(
  m: Omit<RunFeedMessage, "id" | "role">,
  id: string
): RunFeedMessage {
  return { ...m, id, role: "agent" };
}

function user(
  m: Omit<RunFeedMessage, "id" | "role">,
  id: string
): RunFeedMessage {
  return { ...m, id, role: "user" };
}

/**
 * Build feed messages from workspace facts (pure — used by UI and tests).
 */
export function buildBallooningRunFeedMessages(input: {
  attachedFileName?: string | null;
  activeRun: DimensionalExtractionRun | null;
  lastRun: DimensionalExtractionRun | null;
  rows: DimensionalPlanRow[];
  switchedToLabel?: string | null;
  rejectReason?: string | null;
  hasDrawing: boolean;
  extractionComplete?: boolean;
  /** True when the selected version is final (post-download); balloon tools are locked. */
  viewingFinalizedReport?: boolean;
}): RunFeedMessage[] {
  const messages: RunFeedMessage[] = [];
  const pushAgent = (m: Omit<RunFeedMessage, "id" | "role">, id: string) =>
    messages.push(agent(m, id));
  const pushUser = (m: Omit<RunFeedMessage, "id" | "role">, id: string) =>
    messages.push(user(m, id));

  if (input.rejectReason) {
    pushAgent({ text: input.rejectReason, kind: "warn" }, "reject");
  }

  if (input.switchedToLabel) {
    pushAgent({ text: `Switched to ${input.switchedToLabel}`, kind: "ok" }, "switched");
  }

  if (input.viewingFinalizedReport) {
    pushAgent(
      {
        text: "Finalized inspection report — balloon tools are locked.",
        kind: "warn",
        sub: "This version was saved when you used Download Inspection Reports. Use New drawing to edit balloons again.",
      },
      "final-locked"
    );
  }

  if (!input.hasDrawing && !input.attachedFileName && !input.switchedToLabel) {
    pushAgent(
      { text: "Attach a drawing to begin. Progress appears here automatically.", kind: "default" },
      "hint-empty"
    );
    return messages;
  }

  if (input.attachedFileName) {
    pushUser(
      {
        text: "Drawing attached",
        kind: "ok",
        fileName: input.attachedFileName,
      },
      "attached-user"
    );
  }

  if (isExtractionActive(input.activeRun)) {
    pushAgent({ text: "Reading drawing…", kind: "busy" }, "reading");
    return messages;
  }

  const run =
    input.activeRun?.status === "failed"
      ? input.activeRun
      : input.lastRun;

  if (run?.status === "failed") {
    const err = extractionErrorMessage(run) ?? "Extraction failed";
    pushAgent(
      {
        text: err,
        kind: "warn",
        sub: "Fix the drawing or try again.",
        retry: true,
      },
      "failed"
    );
    return messages;
  }

  const showResults =
    run?.status === "completed" || input.extractionComplete || input.rows.length > 0;

  if (showResults) {
    const n =
      typeof run?.statsJson?.proposalsCount === "number"
        ? Number(run.statsJson.proposalsCount)
        : input.rows.length;
    if (n === 0 && (run?.status === "completed" || input.extractionComplete)) {
      pushAgent(
        {
          text: "No balloon drawing detected in this file.",
          kind: "warn",
          sub: "Try another PDF from job files or upload a dimensional drawing.",
        },
        "no-drawing"
      );
      return messages;
    }
    const m = needsReviewCount(input.rows);
    pushAgent(
      { text: `${n} dimension${n === 1 ? "" : "s"} found`, kind: "ok" },
      "found"
    );
    if (m > 0) {
      pushAgent(
        {
          text: `${m} need review`,
          kind: "warn",
          sub: "Check low-confidence rows in Measurements.",
        },
        "review"
      );
    }
    if (!versionHasPrintedBalloons(input.rows) && input.rows.length > 0) {
      pushAgent(
        {
          text: "No printed balloons found. Rows are numbered 1 to n.",
          kind: "ok",
        },
        "no-balloons"
      );
    }
    if (!input.viewingFinalizedReport) {
      pushAgent(
        {
          text: "Ready. Edit anything you need, then download the inspection report.",
          kind: "ok",
          sub: "Download Inspection Reports finalizes this draft and locks balloon tools on this version.",
        },
        "ready"
      );
    }
  }

  return messages;
}
