import { priorSegmentSetupIsComplete } from "../services/schedulingAssignmentMeta";
import {
  applyFoRejectedRework,
  applySetupPieceCreditOnce,
  healSetupPieceCreditIfDue,
  plannedSetupMinutesTotal,
  reverseSetupPieceCreditIfPresent,
} from "../services/foRunPieceCreditService";
import {
  estimateProducedFromRuntimeElapsed,
  getBaselineProducedQty,
  getBaselineProducedQtyForPartSwitch,
} from "../services/schedulingAssignmentMeta";
import { foRuleLaborRuntimePlan } from "../services/operationTimePlan";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";

describe("FO run-piece credit", () => {
  const prev = process.env.FO_RUN_PIECE_RULE;

  afterEach(() => {
    if (prev === undefined) delete process.env.FO_RUN_PIECE_RULE;
    else process.env.FO_RUN_PIECE_RULE = prev;
  });

  function job(partial: Partial<SalesOrderItemJob> = {}): SalesOrderItemJob {
    return {
      ordered_qty: 10,
      produced_qty: 0,
      is_fully_subcontracted: false,
      first_off_required: false,
      ...partial,
    } as SalesOrderItemJob;
  }

  function assignment(partial: Partial<JobScheduleAssignment> = {}): JobScheduleAssignment {
    return {
      assignedQuantity: 10,
      estimatedRuntimeMinutes: 18,
      firstOffRequired: false,
      firstOffStatus: "not_required",
      schedulingStatus: "setup_ready",
      setupTimeMinutes: 10,
      setupAttemptCount: 1,
      foAttemptCount: 0,
      notes: null,
      ...partial,
    } as JobScheduleAssignment;
  }

  it("baseline shows 1 after FO approved when produced_qty lagged (flag ON)", () => {
    process.env.FO_RUN_PIECE_RULE = "true";
    expect(
      getBaselineProducedQty({
        assignedQuantity: 4,
        firstOffRequired: true,
        firstOffStatus: "approved",
        schedulingStatus: "setup_ready",
        job: { ordered_qty: 4, produced_qty: 0, first_off_required: true },
        notes: null,
      })
    ).toBe(1);
  });

  it("credits once and is idempotent", () => {
    process.env.FO_RUN_PIECE_RULE = "true";
    const j = job({ ordered_qty: 4 });
    const a = assignment({ assignedQuantity: 4 });
    expect(applySetupPieceCreditOnce(a, j)).toBe(true);
    expect(j.produced_qty).toBe(1);
    expect(applySetupPieceCreditOnce(a, j)).toBe(false);
    expect(j.produced_qty).toBe(1);
  });

  it("flag OFF does not credit", () => {
    delete process.env.FO_RUN_PIECE_RULE;
    const j = job();
    const a = assignment();
    expect(applySetupPieceCreditOnce(a, j)).toBe(false);
    expect(j.produced_qty).toBe(0);
  });

  it("part-switch baseline hides credit until labor starts", () => {
    process.env.FO_RUN_PIECE_RULE = "true";
    const notes = JSON.stringify({ _setupPieceCredited: true });
    const j = job({ produced_qty: 1, ordered_qty: 4 });
    expect(
      getBaselineProducedQty({
        assignedQuantity: 4,
        job: j,
        notes,
        schedulingStatus: "setup_ready",
      })
    ).toBe(1);
    expect(
      getBaselineProducedQtyForPartSwitch({
        assignedQuantity: 4,
        job: j,
        notes,
        schedulingStatus: "setup_ready",
      })
    ).toBe(0);
    expect(
      getBaselineProducedQtyForPartSwitch({
        assignedQuantity: 4,
        job: j,
        notes,
        schedulingStatus: "running",
        actualOperationStartTime: new Date(),
      })
    ).toBe(1);
  });

  it("remaining run plan does not double-reduce after credit (FO and no-FO)", () => {
    process.env.FO_RUN_PIECE_RULE = "true";
    const base = {
      estimatedRuntimeMinutes: 18,
      assignedQuantity: 10,
      notes: JSON.stringify({ _setupPieceCredited: true }),
      job: { ordered_qty: 10, produced_qty: 1, first_off_required: false },
      baselineProduced: 1,
    };
    const noFo = foRuleLaborRuntimePlan({
      ...base,
      firstOffRequired: false,
      firstOffStatus: "not_required",
    });
    expect(noFo!.remainingRunPieces).toBe(9);
    expect(noFo!.remainingRunMinutes).toBe(18);

    const fo = foRuleLaborRuntimePlan({
      ...base,
      firstOffRequired: true,
      firstOffStatus: "approved",
      job: { ...base.job, first_off_required: true },
    });
    expect(fo!.remainingRunPieces).toBe(9);
    expect(fo!.remainingRunMinutes).toBe(18);
  });

  it("labor estimate uses run-piece denominator (9 not 10)", () => {
    process.env.FO_RUN_PIECE_RULE = "true";
    const est = estimateProducedFromRuntimeElapsed(
      {
        assignedQuantity: 10,
        estimatedRuntimeMinutes: 18,
        firstOffRequired: false,
        firstOffStatus: "not_required",
        notes: JSON.stringify({ _setupPieceCredited: true }),
        job: { ordered_qty: 10, produced_qty: 1 },
        schedulingStatus: "running",
        actualOperationStartTime: new Date(),
      },
      120
    );
    expect(est).toBe(2);
  });

  it("FO reject rework increments attempts and reverses credit", () => {
    process.env.FO_RUN_PIECE_RULE = "true";
    const j = job({ ordered_qty: 10, produced_qty: 1, first_off_required: true });
    const a = assignment({
      firstOffRequired: true,
      firstOffStatus: "approved",
      schedulingStatus: "setup_ready",
      setupAttemptCount: 1,
      foAttemptCount: 0,
      notes: JSON.stringify({
        _setupPieceCredited: true,
        _setupCompletedAt: new Date().toISOString(),
        _timeSessionsLog: [{ phase: "setup", status: "completed", durationSeconds: 600 }],
      }),
    });
    expect(applyFoRejectedRework(a, j)).toBe(true);
    expect(a.schedulingStatus).toBe("setup_pending");
    expect(a.firstOffStatus).toBe("pending");
    expect(a.setupAttemptCount).toBe(2);
    expect(a.foAttemptCount).toBe(1);
    expect(j.produced_qty).toBe(0);
    const meta = JSON.parse(a.notes!);
    expect(meta.fo_rejected_attempt_1).toBeDefined();
    expect(meta._setupPieceCredited).toBeUndefined();
  });

  it("planned setup minutes multiply by setup_attempt_count when flag ON", () => {
    process.env.FO_RUN_PIECE_RULE = "true";
    expect(plannedSetupMinutesTotal({ setupTimeMinutes: 10, setupAttemptCount: 2 })).toBe(20);
    delete process.env.FO_RUN_PIECE_RULE;
    expect(plannedSetupMinutesTotal({ setupTimeMinutes: 10, setupAttemptCount: 2 })).toBe(10);
  });

  it("after labor starts, switch baseline includes setup credit", () => {
    process.env.FO_RUN_PIECE_RULE = "true";
    const j = job({ produced_qty: 1, ordered_qty: 10 });
    const notes = JSON.stringify({ _setupPieceCredited: true });
    const switchBaseline = getBaselineProducedQtyForPartSwitch({
      assignedQuantity: 10,
      job: j,
      notes,
      schedulingStatus: "running",
      actualOperationStartTime: new Date(),
    });
    const est = estimateProducedFromRuntimeElapsed(
      {
        assignedQuantity: 10,
        estimatedRuntimeMinutes: 18,
        job: j,
        notes,
        schedulingStatus: "running",
        actualOperationStartTime: new Date(),
      },
      0,
      { baseline: switchBaseline }
    );
    expect(switchBaseline).toBe(1);
    expect(est).toBe(1);
  });

  it("reverse credit is idempotent", () => {
    process.env.FO_RUN_PIECE_RULE = "true";
    const j = job({ produced_qty: 1 });
    const a = assignment({ notes: JSON.stringify({ _setupPieceCredited: true }) });
    expect(reverseSetupPieceCreditIfPresent(a, j)).toBe(true);
    expect(j.produced_qty).toBe(0);
    expect(reverseSetupPieceCreditIfPresent(a, j)).toBe(false);
  });

  it("FO reject rework lets setup restart (clears _setupCompletedByUserId, keeps it for notify)", () => {
    process.env.FO_RUN_PIECE_RULE = "true";
    const j = job({ ordered_qty: 5, produced_qty: 0, first_off_required: true });
    const a = assignment({
      firstOffRequired: true,
      firstOffStatus: "pending",
      schedulingStatus: "setup_ready",
      notes: JSON.stringify({ _setupCompletedByUserId: 22, _setupResponsibleUserId: 22 }),
    });
    expect(applyFoRejectedRework(a, j)).toBe(true);
    expect(a.schedulingStatus).toBe("setup_pending");
    expect(priorSegmentSetupIsComplete(a.notes, a.schedulingStatus)).toBe(false);
    const meta = JSON.parse(a.notes!);
    expect(meta._setupCompletedByUserId).toBeUndefined();
    expect(meta._foRejectedSetupByUserId).toBe(22);
    expect(j.produced_qty).toBe(0);
  });

  it("process workcenters get the setup piece and FO rework like machines", () => {
    process.env.FO_RUN_PIECE_RULE = "true";
    const j = job({ produced_qty: 0, ordered_qty: 10, first_off_required: true });
    const a = assignment({
      firstOffRequired: true,
      firstOffStatus: "approved",
      schedulingStatus: "setup_ready",
      machine: { category: "process" } as any,
    });
    expect(applySetupPieceCreditOnce(a, j)).toBe(true);
    expect(j.produced_qty).toBe(1);
    expect(applySetupPieceCreditOnce(a, j)).toBe(false);
    expect(j.produced_qty).toBe(1);
    expect(applyFoRejectedRework(a, j)).toBe(true);
    expect(j.produced_qty).toBe(0);
  });

  it("qty=1 zero-run does not heal/credit produced until labor starts", async () => {
    process.env.FO_RUN_PIECE_RULE = "true";
    const j = job({ ordered_qty: 1, produced_qty: 0 });
    const a = assignment({
      assignedQuantity: 1,
      estimatedRuntimeMinutes: 0,
      schedulingStatus: "setup_ready",
      notes: JSON.stringify({ _setupCompletedAt: new Date().toISOString() }),
    });
    expect(await healSetupPieceCreditIfDue(a, j)).toBe(false);
    expect(j.produced_qty).toBe(0);
    expect(
      getBaselineProducedQty({
        assignedQuantity: 1,
        schedulingStatus: "setup_ready",
        firstOffRequired: false,
        firstOffStatus: "not_required",
        job: j,
        notes: a.notes,
      })
    ).toBe(0);

    a.actualOperationStartTime = new Date();
    a.schedulingStatus = "running";
    expect(await healSetupPieceCreditIfDue(a, j)).toBe(true);
    expect(j.produced_qty).toBe(1);
  });
});