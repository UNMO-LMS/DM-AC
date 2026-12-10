import * as fs from "fs";
import * as path from "path";
import {
  calculateOperationTime,
  plannedRunPieces,
  remainingRunPiecesAfterBaseline,
} from "../shared/operationTime";

describe("operationTime — shared sync", () => {
  it("repo-root shared/operationTime.ts matches backend/src/shared copy", () => {
    const root = path.resolve(__dirname, "../../../shared/operationTime.ts");
    const copy = path.resolve(__dirname, "../shared/operationTime.ts");
    expect(fs.existsSync(root)).toBe(true);
    expect(fs.existsSync(copy)).toBe(true);
    expect(fs.readFileSync(root, "utf8")).toBe(fs.readFileSync(copy, "utf8"));
  });
});

describe("calculateOperationTime — client worked examples", () => {
  it("OP1: setup 5, run 1/pc, qty 10, FO required → 14 (5 + 9)", () => {
    const r = calculateOperationTime({
      setupMinutes: 5,
      runPerPieceMinutes: 1,
      qty: 10,
      foRequired: true,
      foStatus: "approved",
    });
    expect(r.setupMinutesTotal).toBe(5);
    expect(r.runPieces).toBe(9);
    expect(r.runMinutesTotal).toBe(9);
    expect(r.totalMinutes).toBe(14);
  });

  it("OP1 same with FO NOT required → still 14 (setup produces 1 piece)", () => {
    const r = calculateOperationTime({
      setupMinutes: 5,
      runPerPieceMinutes: 1,
      qty: 10,
      foRequired: false,
    });
    expect(r.runPieces).toBe(9);
    expect(r.totalMinutes).toBe(14);
  });

  it("OP2: setup 10, run 2/pc, qty 10 → 28 (10 + 18)", () => {
    const r = calculateOperationTime({
      setupMinutes: 10,
      runPerPieceMinutes: 2,
      qty: 10,
      foRequired: true,
    });
    expect(r.totalMinutes).toBe(28);
  });

  it("OP2 with one FO rejection: setup×2 + 18 run = 38", () => {
    const r = calculateOperationTime({
      setupMinutes: 10,
      runPerPieceMinutes: 2,
      qty: 10,
      foRequired: true,
      setupAttemptCount: 2,
    });
    expect(r.totalMinutes).toBe(38);
  });

  it("OP2 with two FO rejections: setup×3 + 18 = 48", () => {
    const r = calculateOperationTime({
      setupMinutes: 10,
      runPerPieceMinutes: 2,
      qty: 10,
      setupAttemptCount: 3,
    });
    expect(r.totalMinutes).toBe(48);
  });
});

describe("calculateOperationTime — edges", () => {
  it("qty = 1 → runPieces 0, total = setup only", () => {
    const r = calculateOperationTime({
      setupMinutes: 5,
      runPerPieceMinutes: 1,
      qty: 1,
      foRequired: false,
    });
    expect(r.runPieces).toBe(0);
    expect(r.runMinutesTotal).toBe(0);
    expect(r.totalMinutes).toBe(5);
  });

  it("qty = 0 → runPieces 0 (not coerced to 1)", () => {
    const r = calculateOperationTime({
      setupMinutes: 5,
      runPerPieceMinutes: 2,
      qty: 0,
      foRequired: false,
    });
    expect(r.runPieces).toBe(0);
    expect(plannedRunPieces({ qty: 0 })).toBe(0);
  });

  it("subcontracted → full qty × run", () => {
    const r = calculateOperationTime({
      setupMinutes: 10,
      runPerPieceMinutes: 2,
      qty: 10,
      foRequired: true,
      isSubcontracted: true,
    });
    expect(r.runPieces).toBe(10);
    expect(r.totalMinutes).toBe(30);
  });

  it("FO pending (optimistic) → same as approved (qty - 1)", () => {
    const pending = calculateOperationTime({
      setupMinutes: 10,
      runPerPieceMinutes: 2,
      qty: 10,
      foRequired: true,
      foStatus: "pending",
    });
    expect(pending.runPieces).toBe(9);
    expect(pending.totalMinutes).toBe(28);
  });

  it("run per piece = 0 → run minutes 0, no NaN", () => {
    const r = calculateOperationTime({
      setupMinutes: 10,
      runPerPieceMinutes: 0,
      qty: 10,
    });
    expect(r.runMinutesTotal).toBe(0);
    expect(Number.isFinite(r.totalMinutes)).toBe(true);
  });

  it("setup = 0 → setup total 0", () => {
    const r = calculateOperationTime({
      setupMinutes: 0,
      runPerPieceMinutes: 2,
      qty: 10,
    });
    expect(r.totalMinutes).toBe(18);
  });
});

describe("double-count guard — setup piece credit vs remaining run", () => {
  it("10 pcs, FO approved, baseline 1, setupPieceCredited → remaining 9 (not 8)", () => {
    const r = calculateOperationTime({
      setupMinutes: 10,
      runPerPieceMinutes: 2,
      qty: 10,
      foRequired: true,
      baselineProduced: 1,
      setupPieceCredited: true,
    });
    expect(r.runPieces).toBe(9);
    expect(r.remainingRunPieces).toBe(9);
    expect(r.remainingRunMinutes).toBe(18);
    expect(remainingRunPiecesAfterBaseline(9, 1, false)).toBe(8);
    expect(remainingRunPiecesAfterBaseline(9, 1, true)).toBe(9);
  });

  it("10 pcs, NO FO, setup complete credit, baseline 1 → remaining 9 / 18 min", () => {
    const r = calculateOperationTime({
      setupMinutes: 10,
      runPerPieceMinutes: 2,
      qty: 10,
      foRequired: false,
      baselineProduced: 1,
      setupPieceCredited: true,
    });
    expect(r.runPieces).toBe(9);
    expect(r.remainingRunPieces).toBe(9);
    expect(r.remainingRunMinutes).toBe(18);
    expect(r.remainingRunMinutes).not.toBe(16.2);
  });
});
