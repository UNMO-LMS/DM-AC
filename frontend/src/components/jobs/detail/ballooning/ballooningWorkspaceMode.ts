import type { BallooningWorkspaceMode } from "./ballooningTypes";

export function resolveBallooningWorkspaceMode(input: {
  isDraft: boolean;
  hasDrawing: boolean;
  extractionInProgress: boolean;
  lastRunFailed: boolean;
  viewingHistoryFinal: boolean;
}): BallooningWorkspaceMode {
  if (input.viewingHistoryFinal) return "historyRO";
  if (!input.hasDrawing && input.isDraft) return "empty";
  if (input.extractionInProgress) return "running";
  if (input.lastRunFailed && input.isDraft) return "failed";
  if (input.isDraft || input.hasDrawing) return "done";
  return "empty";
}
