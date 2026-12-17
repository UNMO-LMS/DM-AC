import { describe, expect, it } from "vitest";
import type { DimensionalExtractionRun, DimensionalPlanRow } from "../../../../api/jobDimensionalInspectionApi";
import { buildBallooningRunFeedMessages } from "./ballooningRunFeedModel";

function row(partial: Partial<DimensionalPlanRow>): DimensionalPlanRow {
  return {
    id: 1,
    ref: 1,
    sortIndex: 0,
    dimensionText: "10",
    minValue: "9",
    maxValue: "11",
    source: "printed",
    confidence: "high",
    locked: false,
    extractionMetaJson: null,
    ...partial,
  };
}

function run(partial: Partial<DimensionalExtractionRun>): DimensionalExtractionRun {
  return {
    id: 1,
    planVersionId: 1,
    status: "completed",
    mode: "text_layer",
    dpi: 300,
    drawingPage: 1,
    statsJson: null,
    logJson: null,
    startedAt: null,
    completedAt: null,
    createdAt: new Date().toISOString(),
    ...partial,
  };
}

describe("buildBallooningRunFeedMessages", () => {
  it("empty workspace prompts attach", () => {
    const messages = buildBallooningRunFeedMessages({
      activeRun: null,
      lastRun: null,
      rows: [],
      hasDrawing: false,
    });
    expect(messages[0]?.role).toBe("agent");
    expect(messages[0]?.text).toMatch(/Attach a drawing/);
  });

  it("running shows single Reading line from agent", () => {
    const messages = buildBallooningRunFeedMessages({
      attachedFileName: "part.pdf",
      activeRun: run({ status: "running" }),
      lastRun: null,
      rows: [],
      hasDrawing: true,
    });
    expect(messages.some((m) => m.role === "user" && m.fileName === "part.pdf")).toBe(true);
    expect(messages.some((m) => m.role === "agent" && m.kind === "busy")).toBe(true);
  });

  it("completed shows N found and user attach", () => {
    const messages = buildBallooningRunFeedMessages({
      attachedFileName: "part.pdf",
      activeRun: null,
      lastRun: run({ status: "completed", statsJson: { proposalsCount: 6 } }),
      rows: [row({ confidence: "high" }), row({ id: 2, ref: 2, confidence: "low" })],
      hasDrawing: true,
      extractionComplete: true,
    });
    expect(messages.some((m) => m.text === "6 dimensions found")).toBe(true);
    expect(messages.some((m) => m.text === "1 need review")).toBe(true);
  });

  it("no printed balloons message when partial drawing missing meta", () => {
    const messages = buildBallooningRunFeedMessages({
      activeRun: null,
      lastRun: run({ status: "completed" }),
      rows: [row({}), row({ id: 2, ref: 2 })],
      hasDrawing: true,
      extractionComplete: true,
    });
    expect(messages.some((m) => m.text.includes("No printed balloons found"))).toBe(true);
  });

  it("failed includes retry on agent", () => {
    const messages = buildBallooningRunFeedMessages({
      activeRun: null,
      lastRun: run({ status: "failed", logJson: { error: "Timed out" } }),
      rows: [],
      hasDrawing: true,
    });
    const failed = messages.find((m) => m.id === "failed");
    expect(failed?.role).toBe("agent");
    expect(failed?.retry).toBe(true);
  });

  it("switched entry message", () => {
    const messages = buildBallooningRunFeedMessages({
      activeRun: null,
      lastRun: run({ status: "completed" }),
      rows: [row({})],
      switchedToLabel: "flange.pdf",
      hasDrawing: true,
    });
    expect(messages[0]?.text).toBe("Switched to flange.pdf");
  });

  it("shows tools locked message on finalized report", () => {
    const messages = buildBallooningRunFeedMessages({
      activeRun: null,
      lastRun: run({ status: "completed" }),
      rows: [row({})],
      hasDrawing: true,
      viewingFinalizedReport: true,
    });
    expect(messages.some((m) => m.id === "final-locked")).toBe(true);
    expect(messages.some((m) => m.id === "ready")).toBe(false);
  });

  it("warns when extraction completed with zero dimensions", () => {
    const messages = buildBallooningRunFeedMessages({
      attachedFileName: "empty.pdf",
      activeRun: null,
      lastRun: run({ status: "completed", statsJson: { proposalsCount: 0 } }),
      rows: [],
      hasDrawing: true,
      extractionComplete: true,
    });
    expect(messages.some((m) => m.text.includes("No balloon drawing detected"))).toBe(true);
  });
});
