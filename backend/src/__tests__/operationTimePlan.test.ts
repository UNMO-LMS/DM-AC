import {
  extractRoutingLookupFromJobNotes,
  foPlanAssumesApproved,
  foRuleLaborRuntimePlan,
  isRuntimePlanBackfillEligible,
  isZeroRunShopFloorAssignment,
  isRunRulePlanned,
  plannedEstimatedRuntimeMinutes,
  resolveAssignmentPlanningQty,
  runPerPieceFromStoredTotal,
  runtimePlanFromRouting,
} from "../services/operationTimePlan";

describe("operationTimePlan — FO_RUN_PIECE_RULE gate", () => {
  const prev = process.env.FO_RUN_PIECE_RULE;

  afterEach(() => {
    if (prev === undefined) delete process.env.FO_RUN_PIECE_RULE;
    else process.env.FO_RUN_PIECE_RULE = prev;
  });

  it("flag OFF → full qty × run (identical to today)", () => {
    delete process.env.FO_RUN_PIECE_RULE;
    expect(
      plannedEstimatedRuntimeMinutes({
        qty: 10,
        runPerPieceMinutes: 2,
        foRequired: true,
      })
    ).toBe(20);
    expect(
      plannedEstimatedRuntimeMinutes({
        qty: 10,
        runPerPieceMinutes: 2,
        foRequired: true,
        legacyMinOne: true,
      })
    ).toBe(20);
  });

  it("flag ON + FO required → (qty-1) × run", () => {
    process.env.FO_RUN_PIECE_RULE = "true";
    expect(
      plannedEstimatedRuntimeMinutes({
        qty: 10,
        runPerPieceMinutes: 2,
        foRequired: true,
      })
    ).toBe(18);
    expect(
      plannedEstimatedRuntimeMinutes({
        qty: 10,
        runPerPieceMinutes: 1,
        foRequired: true,
      })
    ).toBe(9);
  });

  it("flag ON + FO not required → still (qty-1) × run (setup produces 1 piece)", () => {
    process.env.FO_RUN_PIECE_RULE = "1";
    expect(
      plannedEstimatedRuntimeMinutes({
        qty: 10,
        runPerPieceMinutes: 2,
        foRequired: false,
      })
    ).toBe(18);
  });

  it("flag ON + subcontract → full qty × run", () => {
    process.env.FO_RUN_PIECE_RULE = "on";
    expect(
      plannedEstimatedRuntimeMinutes({
        qty: 10,
        runPerPieceMinutes: 2,
        foRequired: true,
        isSubcontracted: true,
      })
    ).toBe(20);
  });

  it("flag ON + qty 1 → 0 run (no max(1,…))", () => {
    process.env.FO_RUN_PIECE_RULE = "true";
    expect(
      plannedEstimatedRuntimeMinutes({
        qty: 1,
        runPerPieceMinutes: 2,
        foRequired: false,
        legacyMinOne: true,
      })
    ).toBe(0);
  });

  it("flag ON + qty 0 → 0", () => {
    process.env.FO_RUN_PIECE_RULE = "true";
    expect(
      plannedEstimatedRuntimeMinutes({
        qty: 0,
        runPerPieceMinutes: 2,
        foRequired: true,
      })
    ).toBe(0);
  });

  it("backfills a missing plan from routing using the active runtime rule", () => {
    process.env.FO_RUN_PIECE_RULE = "true";
    expect(
      runtimePlanFromRouting({ qty: 10, runPerPieceMinutes: 2 })
    ).toBe(18);
    expect(
      runtimePlanFromRouting({ qty: 10, runPerPieceMinutes: 2, isProcess: true })
    ).toBe(18);
    expect(runtimePlanFromRouting({ qty: 1, runPerPieceMinutes: 2 })).toBeNull();
  });

  it("only backfills zero-runtime assignments that have not started", () => {
    const pending = { estimatedRuntimeMinutes: 0, schedulingStatus: "pending" };
    expect(isRuntimePlanBackfillEligible(pending)).toBe(true);
    expect(isRuntimePlanBackfillEligible({ ...pending, estimatedRuntimeMinutes: 5 })).toBe(false);
    expect(isRuntimePlanBackfillEligible({ ...pending, schedulingStatus: "running" })).toBe(false);
    expect(isRuntimePlanBackfillEligible({ ...pending, actualSetupStartTime: new Date() })).toBe(false);
    expect(isRuntimePlanBackfillEligible({ ...pending, actualEndTime: new Date() })).toBe(false);
  });

  it("reverse per-piece: only with runRulePlanned marker (legacy boolean foRequired is ignored)", () => {
    process.env.FO_RUN_PIECE_RULE = "true";
    // Legacy 4-arg foRequired=true must NOT invert with (qty-1) — no marker
    expect(runPerPieceFromStoredTotal(18, 10, true, false)).toBe(1.8);
    expect(runPerPieceFromStoredTotal(20, 10, true, false)).toBe(2);
    // Explicit marker → invert with planned pieces
    expect(
      runPerPieceFromStoredTotal(18, 10, { isSubcontracted: false, runRulePlanned: true })
    ).toBe(2);
    delete process.env.FO_RUN_PIECE_RULE;
    // Flag OFF does not matter for invert — marker is what counts
    expect(
      runPerPieceFromStoredTotal(18, 10, { isSubcontracted: false, runRulePlanned: true })
    ).toBe(2);
  });

  it("qty=1 marked total 0 → per-piece cannot be derived (caller uses routing)", () => {
    process.env.FO_RUN_PIECE_RULE = "true";
    expect(
      runPerPieceFromStoredTotal(0, 1, { runRulePlanned: true })
    ).toBe(0);
  });

  it("isRunRulePlanned reads column or notes", () => {
    expect(isRunRulePlanned({ runRulePlanned: true })).toBe(true);
    expect(isRunRulePlanned({ notes: JSON.stringify({ _runRulePlanned: true }) })).toBe(true);
    expect(isRunRulePlanned({ notes: "{}" })).toBe(false);
  });

  it("timer plan: 10 pcs, 2 min/pc, setup credited (no FO) → remaining 18 min / 9 pieces", () => {
    process.env.FO_RUN_PIECE_RULE = "true";
    const plan = foRuleLaborRuntimePlan({
      estimatedRuntimeMinutes: 18,
      assignedQuantity: 10,
      firstOffRequired: false,
      firstOffStatus: "not_required",
      notes: JSON.stringify({ _setupPieceCredited: true }),
      job: { ordered_qty: 10, produced_qty: 1, first_off_required: false },
      baselineProduced: 1,
    });
    expect(plan).not.toBeNull();
    expect(plan!.runPieces).toBe(9);
    expect(plan!.remainingRunPieces).toBe(9);
    expect(plan!.remainingRunMinutes).toBe(18);
    expect(plan!.remainingRunMinutes).not.toBe(16.2);
  });

  it("fo_plan_assumes_approved only when flag ON and FO pending", () => {
    delete process.env.FO_RUN_PIECE_RULE;
    expect(
      foPlanAssumesApproved({
        firstOffRequired: true,
        firstOffStatus: "pending",
        job: { first_off_required: true },
      })
    ).toBe(false);

    process.env.FO_RUN_PIECE_RULE = "true";
    expect(
      foPlanAssumesApproved({
        firstOffRequired: true,
        firstOffStatus: "pending",
        job: { first_off_required: true },
      })
    ).toBe(true);
    expect(
      foPlanAssumesApproved({
        firstOffRequired: true,
        firstOffStatus: "approved",
        job: { first_off_required: true },
      })
    ).toBe(false);
    expect(
      foPlanAssumesApproved({
        firstOffRequired: false,
        firstOffStatus: "not_required",
        job: { first_off_required: false },
      })
    ).toBe(false);
  });

  it("isZeroRunShopFloorAssignment when qty 1 and flag ON", () => {
    delete process.env.FO_RUN_PIECE_RULE;
    expect(isZeroRunShopFloorAssignment({ assignedQuantity: 1 })).toBe(false);
    process.env.FO_RUN_PIECE_RULE = "true";
    expect(isZeroRunShopFloorAssignment({ assignedQuantity: 1 })).toBe(true);
    expect(isZeroRunShopFloorAssignment({ assignedQuantity: 4 })).toBe(false);
    expect(
      isZeroRunShopFloorAssignment({
        assignedQuantity: 1,
        machine: { category: "process" },
      })
    ).toBe(true);
  });

  it("applies FO_RUN_PIECE_RULE runtime planning to process workcenters like machines", () => {
    process.env.FO_RUN_PIECE_RULE = "true";
    expect(
      plannedEstimatedRuntimeMinutes({
        qty: 10,
        runPerPieceMinutes: 2,
        isProcess: true,
      })
    ).toBe(18);
    expect(
      foRuleLaborRuntimePlan({
        estimatedRuntimeMinutes: 18,
        assignedQuantity: 10,
        machine: { category: "process" },
        job: { ordered_qty: 10, produced_qty: 0 },
      })
    ).not.toBeNull();
    expect(
      foPlanAssumesApproved({
        firstOffRequired: true,
        firstOffStatus: "pending",
        machine: { category: "process" },
        job: { first_off_required: true },
      })
    ).toBe(true);
  });

  it("resolveAssignmentPlanningQty falls back to orderedQty when assignedQuantity is 0 or null", () => {
    expect(resolveAssignmentPlanningQty(5, 10)).toBe(5);
    expect(resolveAssignmentPlanningQty(0, 10)).toBe(10);
    expect(resolveAssignmentPlanningQty(null, 10)).toBe(10);
    expect(resolveAssignmentPlanningQty(undefined, -3)).toBe(0);
    expect(resolveAssignmentPlanningQty(null, null)).toBe(0);
  });

  it("extractRoutingLookupFromJobNotes parses sequence and operation name across formats", () => {
    expect(extractRoutingLookupFromJobNotes("Operation: Mill (Sequence: 2)")).toEqual({
      sequence: 2,
      operationName: "Mill",
    });
    expect(extractRoutingLookupFromJobNotes("Operation: Weld (B)\nSequence: 3")).toEqual({
      sequence: 3,
      operationName: "Weld",
    });
    expect(extractRoutingLookupFromJobNotes("Operation: Laser Cut")).toEqual({
      sequence: 0,
      operationName: "Laser Cut",
    });
    expect(extractRoutingLookupFromJobNotes(null)).toEqual({
      sequence: 0,
      operationName: null,
    });
  });
});
