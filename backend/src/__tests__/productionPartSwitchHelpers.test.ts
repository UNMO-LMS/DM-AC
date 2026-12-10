import {
  getFinishedGoodsReservedQtyFromNotes,
  isFinishedGoodsReservedForSalesOrder,
  jobNeedsReserveForSalesOrder,
} from "../services/jobFinishedGoodsReservation";
import {
  breakProducedQtyAfterSwitch,
  isMergeableSwitchedPartCard,
  isSwitchedProductionPartAssignment,
  shouldCreateSeparateNextOpBatchForSwitch,
  switchableUnitsOnCard,
} from "../services/productionPartSwitchService";
import {
  creditProducedQtyForCompletedCard,
  estimateProducedFromRuntimeElapsed,
  getBaselineProducedQty,
  priorSegmentSetupIsComplete,
  isSetupCompleteOnAssignment,
  cardHasStartedSetupOrLaborOnThisOperation,
  unitsFromProgressPercent,
} from "../services/schedulingAssignmentMeta";
import { finishedQtyOnFinalOperation } from "../services/jobCompletionService";

describe("partial production switch helpers", () => {
  it("lets a later batch switch after an earlier quantity already moved", () => {
    // 10 ordered, 2 switched, 8 left. 2 more made on the remainder must still move.
    expect(switchableUnitsOnCard(8, 2)).toBe(2);
    expect(switchableUnitsOnCard(8, 0)).toBe(0);
    expect(switchableUnitsOnCard(8, 8)).toBe(0);
  });

  it("detects switched production part assignments", () => {
    expect(
      isSwitchedProductionPartAssignment({ productionPartId: 12, notes: null })
    ).toBe(true);
    expect(
      isSwitchedProductionPartAssignment({
        productionPartId: null,
        notes: JSON.stringify({ _switchedPart: true, _switchedPartLabel: "Part A" }),
      })
    ).toBe(true);
    expect(
      isSwitchedProductionPartAssignment({
        productionPartId: null,
        notes: JSON.stringify({ Operation: "OP2 Milling" }),
      })
    ).toBe(false);
  });

  it("zeros progress on remainder after break when nothing new was made on the card", () => {
    expect(
      getBaselineProducedQty({
        assignedQuantity: 9,
        job: { produced_qty: 1, ordered_qty: 10 },
        notes: JSON.stringify({
          _remainingAfterPartialSwitch: true,
          _switchedOutQty: 1,
          _breakProducedQty: breakProducedQtyAfterSwitch(0, 1),
        }),
      })
    ).toBe(0);
  });

  it("zeros remainder progress after switching away the only finished unit post-break", () => {
    const notesAfterSwitch = JSON.stringify({
      _remainingAfterPartialSwitch: true,
      _brokenAt: "2026-10-26T10:00:00.000Z",
      _switchedOutQty: 1,
      _breakProducedQty: breakProducedQtyAfterSwitch(0, 1),
    });
    expect(
      getBaselineProducedQty({
        assignedQuantity: 3,
        job: { produced_qty: 1, ordered_qty: 10 },
        notes: notesAfterSwitch,
      })
    ).toBe(0);
  });

  it("switchable produced on switched Part A respects break qty (not shared op job produced_qty)", () => {
    expect(
      estimateProducedFromRuntimeElapsed(
        {
          assignedQuantity: 4,
          productionPartId: 31,
          estimatedRuntimeMinutes: 4,
          job: { produced_qty: 10, ordered_qty: 10 },
          notes: JSON.stringify({
            _switchedPart: true,
            _breakProducedQty: 2,
            _switchedOutQty: 3,
          }),
        },
        0
      )
    ).toBe(2);
    expect(switchableUnitsOnCard(4, 2)).toBe(2);
  });

  it("switched Part A on OP2 shows 0/4 after forwarding 3 with no labor on remainder", () => {
    expect(
      getBaselineProducedQty({
        assignedQuantity: 4,
        productionPartId: 31,
        job: { produced_qty: 0, ordered_qty: 10 },
        notes: JSON.stringify({
          _switchedPart: true,
          _switchedOutQty: 3,
          _breakProducedQty: 0,
          _segmentSwitchedAt: "2026-10-26T11:00:00.000Z",
        }),
      })
    ).toBe(0);
  });

  it("counts on-card production on remainder after a prior switch", () => {
    expect(
      getBaselineProducedQty({
        assignedQuantity: 4,
        job: { produced_qty: 2, ordered_qty: 10 },
        notes: JSON.stringify({
          _remainingAfterPartialSwitch: true,
          _switchedOutQty: 1,
          _breakProducedQty: breakProducedQtyAfterSwitch(1, 1),
        }),
      })
    ).toBe(1);
  });

  it("keeps units produced but not switched on the remaining card", () => {
    // 4 on op1, 2 finished, 1 moved on. 3 stay, and 1 of those is already done.
    const switchedNow = 1;
    const breakProduced = breakProducedQtyAfterSwitch(2, 0);
    expect(breakProduced).toBe(2);
    expect(
      getBaselineProducedQty({
        assignedQuantity: 3,
        job: { produced_qty: switchedNow, ordered_qty: 4 },
        notes: JSON.stringify({
          _switchedOutQty: switchedNow,
          _breakProducedQty: breakProduced,
        }),
      })
    ).toBe(1);

    // That 1 stays, one more is made (2 on the card), then 1 more is switched.
    const secondBreak = breakProducedQtyAfterSwitch(2, 1);
    expect(
      getBaselineProducedQty({
        assignedQuantity: 2,
        job: { produced_qty: 2, ordered_qty: 4 },
        notes: JSON.stringify({
          _switchedOutQty: 2,
          _breakProducedQty: secondBreak,
        }),
      })
    ).toBe(1);
  });

  it("accumulates produced quantity across consecutive job breaks on a card", () => {
    // Total ordered = 3. First break with 1 unit produced.
    const firstBreakQty = 1;
    const assignmentAfterFirstBreak = {
      assignedQuantity: 3,
      job: { produced_qty: firstBreakQty, ordered_qty: 3 },
      notes: JSON.stringify({
        _breakProducedQty: firstBreakQty,
      }),
    };
    expect(getBaselineProducedQty(assignmentAfterFirstBreak)).toBe(1);

    // Machinist runs setup & labor again, finishes 1 more unit (cumulative 2 of 3).
    // Second break records cumulative 2 produced.
    const secondBreakQty = 2;
    const assignmentAfterSecondBreak = {
      assignedQuantity: 3,
      job: { produced_qty: secondBreakQty, ordered_qty: 3 },
      notes: JSON.stringify({
        _breakProducedQty: secondBreakQty,
      }),
    };
    expect(getBaselineProducedQty(assignmentAfterSecondBreak)).toBe(2);

    // Estimating from runtime: baseline 1 + 1 unit runtime = 2 total.
    // 30 min plan for 3 units = 10 min/unit (600s). 600s elapsed gives 1 unit this segment.
    const estimated = estimateProducedFromRuntimeElapsed(
      {
        assignedQuantity: 3,
        estimatedRuntimeMinutes: 30,
        job: { produced_qty: 1, ordered_qty: 3 },
        notes: JSON.stringify({ _breakProducedQty: 1 }),
      },
      600
    );
    expect(estimated).toBe(2);
  });

  it("treats a pending card with a finished setup as ready for labor", () => {
    expect(
      priorSegmentSetupIsComplete(
        JSON.stringify({ _setupCompletedAt: "2026-10-07T12:00:00.000Z", _segmentSwitchedAt: "2026-10-07T12:05:00.000Z" }),
        "pending"
      )
    ).toBe(true);
    expect(priorSegmentSetupIsComplete(JSON.stringify({ _setupCompletedAt: "2026-10-07T12:00:00.000Z" }), "setup_ready")).toBe(false);
    expect(priorSegmentSetupIsComplete(null, "pending")).toBe(false);
    expect(
      priorSegmentSetupIsComplete(
        JSON.stringify({
          _segmentSwitchedAt: "2026-10-07T12:05:00.000Z",
          _historicLaborSeconds: 94,
        }),
        "paused"
      )
    ).toBe(true);
  });

  it("does not treat a main-line remainder card as a switched merge target", () => {
    expect(
      isMergeableSwitchedPartCard({
        productionPartId: null,
        schedulingStatus: "pending",
        actualOperationStartTime: null,
        notes: JSON.stringify({ _remainingAfterPartialSwitch: true }),
      } as any)
    ).toBe(false);
  });

  it("requires a separate next-op card when switching partial qty off an active switched batch", () => {
    expect(
      shouldCreateSeparateNextOpBatchForSwitch(
        {
          productionPartId: 31,
          schedulingStatus: "setup_ready",
          actualOperationStartTime: null,
          isSetupBroken: false,
          notes: JSON.stringify({
            _switchedPart: true,
            _timeSessionsLog: [{ phase: "setup", status: "completed", durationSeconds: 20 }],
          }),
        } as any,
        3,
        7
      )
    ).toBe(true);
    expect(
      shouldCreateSeparateNextOpBatchForSwitch(
        {
          productionPartId: null,
          schedulingStatus: "pending",
          notes: null,
        } as any,
        3,
        10
      )
    ).toBe(false);
  });

  it("does not merge into a switched card once setup has started on that op", () => {
    expect(
      isMergeableSwitchedPartCard({
        productionPartId: 9,
        schedulingStatus: "setup_ready",
        actualOperationStartTime: null,
        isSetupBroken: false,
        notes: JSON.stringify({
          _switchedPart: true,
          _timeSessionsLog: [
            {
              phase: "setup",
              status: "completed",
              durationSeconds: 30,
            },
          ],
        }),
      } as any)
    ).toBe(false);
    expect(
      isMergeableSwitchedPartCard({
        productionPartId: 9,
        schedulingStatus: "pending",
        actualOperationStartTime: null,
        isSetupBroken: false,
        notes: JSON.stringify({ _switchedPart: true }),
      } as any)
    ).toBe(true);
  });

  it("merges pending switched cards on a new op even when notes carry prior-segment setup metadata", () => {
    expect(
      isMergeableSwitchedPartCard({
        productionPartId: 9,
        schedulingStatus: "pending",
        actualOperationStartTime: null,
        notes: JSON.stringify({
          _switchedPart: true,
          _setupCompletedAt: "2026-10-07T12:00:00.000Z",
          _segmentSwitchedAt: "2026-10-07T12:05:00.000Z",
        }),
      } as any)
    ).toBe(true);
  });

  it("still merges qty into a paused switched card when setup never started (including carried setup metadata)", () => {
    expect(
      isMergeableSwitchedPartCard({
        productionPartId: 9,
        schedulingStatus: "paused",
        actualOperationStartTime: null,
        notes: JSON.stringify({ _switchedPart: true }),
      } as any)
    ).toBe(true);
    expect(
      isMergeableSwitchedPartCard({
        productionPartId: 9,
        schedulingStatus: "paused",
        actualOperationStartTime: null,
        notes: JSON.stringify({
          _switchedPart: true,
          _setupCompletedAt: "2026-10-07T12:00:00.000Z",
        }),
      } as any)
    ).toBe(true);
  });

  it("merges into a broken-pending switched card when Op2 break progress is zero", () => {
    expect(
      isMergeableSwitchedPartCard({
        productionPartId: 9,
        schedulingStatus: "pending",
        isSetupBroken: true,
        actualOperationStartTime: null,
        notes: JSON.stringify({
          _switchedPart: true,
          _breakProducedQty: 0,
          _breakScrappedQty: 0,
        }),
      } as any)
    ).toBe(true);
    expect(
      isMergeableSwitchedPartCard({
        productionPartId: 9,
        schedulingStatus: "pending",
        isSetupBroken: true,
        actualOperationStartTime: null,
        notes: JSON.stringify({ _switchedPart: true }),
      } as any)
    ).toBe(true);
  });

  it("still merges into broken switched card that logged produced qty at break (setup once)", () => {
    expect(
      isMergeableSwitchedPartCard({
        productionPartId: 9,
        schedulingStatus: "pending",
        isSetupBroken: true,
        actualOperationStartTime: null,
        notes: JSON.stringify({
          _switchedPart: true,
          _breakProducedQty: 2,
          _breakScrappedQty: 0,
        }),
      } as any)
    ).toBe(true);
  });

  it("does not merge into a broken switched card that recorded scrap or active labor", () => {
    expect(
      isMergeableSwitchedPartCard({
        productionPartId: 9,
        schedulingStatus: "pending",
        isSetupBroken: true,
        actualOperationStartTime: null,
        notes: JSON.stringify({
          _switchedPart: true,
          _breakProducedQty: 0,
          _breakScrappedQty: 1,
        }),
      } as any)
    ).toBe(false);
    expect(
      isMergeableSwitchedPartCard({
        productionPartId: 9,
        schedulingStatus: "pending",
        isSetupBroken: true,
        actualOperationStartTime: new Date(),
        notes: JSON.stringify({ _switchedPart: true }),
      } as any)
    ).toBe(false);
  });

  it("treats paused post-switch cards as setup-complete for resume", () => {
    expect(
      isSetupCompleteOnAssignment({
        schedulingStatus: "paused",
        actualOperationStartTime: null,
        notes: JSON.stringify({
          _segmentSwitchedAt: "2026-10-07T12:05:00.000Z",
          _historicSetupSeconds: 60,
        }),
      })
    ).toBe(true);
    expect(
      isSetupCompleteOnAssignment({
        schedulingStatus: "paused",
        actualOperationStartTime: null,
        notes: JSON.stringify({ _timeSessionsLog: [{ phase: "setup", status: "active" }] }),
      })
    ).toBe(false);
  });

  it("treats broken cards as setup incomplete so setup must be rerun", () => {
    expect(
      isSetupCompleteOnAssignment({
        schedulingStatus: "pending",
        isSetupBroken: true,
        actualOperationStartTime: null,
        notes: JSON.stringify({
          _segmentSwitchedAt: "2026-10-07T12:05:00.000Z",
          _historicSetupSeconds: 60,
          _setupCompletedAt: "2026-10-07T12:00:00.000Z",
        }),
      })
    ).toBe(false);
    expect(
      isSetupCompleteOnAssignment({
        schedulingStatus: "paused",
        isSetupBroken: true,
        actualOperationStartTime: null,
        notes: JSON.stringify({
          _setupCompletedAt: "2026-10-07T12:00:00.000Z",
        }),
      })
    ).toBe(false);
  });

  it("excludes switched-out units from remaining-card produced baseline", () => {
    expect(
      getBaselineProducedQty({
        assignedQuantity: 4,
        job: { produced_qty: 1, ordered_qty: 5 },
        notes: JSON.stringify({ _switchedOutQty: 1 }),
      })
    ).toBe(0);
    expect(
      getBaselineProducedQty({
        assignedQuantity: 4,
        job: { produced_qty: 3, ordered_qty: 5 },
        notes: JSON.stringify({ _switchedOutQty: 1 }),
      })
    ).toBe(2);
  });

  it("counts every unit when the planned runtime finishes", () => {
    const assignment = {
      assignedQuantity: 3,
      estimatedRuntimeMinutes: 5,
      job: { ordered_qty: 3, produced_qty: 0 },
      notes: null,
    };
    expect(estimateProducedFromRuntimeElapsed(assignment, 5 * 60)).toBe(3);
    expect(estimateProducedFromRuntimeElapsed(assignment, 5 * 60 - 1)).toBe(2);
  });

  it("does not treat a sibling batch as already produced on the next operation", () => {
    const siblingFinished = { produced_qty: 1, ordered_qty: 4 };
    expect(
      getBaselineProducedQty({
        assignedQuantity: 3,
        job: siblingFinished,
        notes: JSON.stringify({
          _remainingAfterPartialSwitch: true,
          _switchedOutToPartQty: 1,
        }),
      })
    ).toBe(0);
    expect(
      getBaselineProducedQty({
        assignedQuantity: 3,
        productionPartId: 9,
        job: siblingFinished,
        notes: JSON.stringify({ _switchedPart: true }),
      })
    ).toBe(0);
    expect(
      estimateProducedFromRuntimeElapsed(
        {
          assignedQuantity: 3,
          estimatedRuntimeMinutes: 3,
          job: siblingFinished,
          notes: JSON.stringify({ _remainingAfterPartialSwitch: true, _switchedOutToPartQty: 1 }),
        },
        3 * 60
      )
    ).toBe(3);
    expect(
      getBaselineProducedQty({
        assignedQuantity: 3,
        productionPartId: 9,
        job: { produced_qty: 1, ordered_qty: 4 },
        notes: JSON.stringify({ _switchedPart: true, _breakProducedQty: 2 }),
      })
    ).toBe(2);
  });

  it("keeps switched units in the produced total when the remainder finishes", () => {
    expect(
      creditProducedQtyForCompletedCard({
        currentProduced: 0,
        assignedQuantity: 3,
        notes: JSON.stringify({ _switchedOutQty: 2 }),
        orderedQty: 5,
      })
    ).toBe(5);
    expect(
      creditProducedQtyForCompletedCard({
        currentProduced: 1,
        assignedQuantity: 2,
        notes: JSON.stringify({ _switchedPart: true, _switchedOutQty: 8 }),
        orderedQty: 10,
      })
    ).toBe(3);
    expect(
      getBaselineProducedQty({
        assignedQuantity: 3,
        job: { produced_qty: 5, ordered_qty: 5 },
        notes: JSON.stringify({ _switchedOutQty: 2 }),
      })
    ).toBe(3);
  });

  it("adds every completed card on the final operation", () => {
    const operations = [
      { id: 1, notes: "Operation: Turn (Sequence: 1)" },
      { id: 2, notes: "Operation: Mill (Sequence: 2)" },
    ];
    expect(
      finishedQtyOnFinalOperation(operations, [
        { jobId: 1, assignedQuantity: 2 },
        { jobId: 2, assignedQuantity: 1 },
        { jobId: 2, assignedQuantity: 2 },
      ])
    ).toBe(3);
  });

  it("counts the last unit when runtime progress is essentially complete", () => {
    expect(unitsFromProgressPercent(100, 5)).toBe(5);
    expect(unitsFromProgressPercent(80, 5)).toBe(4);
    expect(unitsFromProgressPercent((4.999 / 5) * 100, 5)).toBe(5);
  });

  it("sums incremental reservation engine notes", () => {
    const notes =
      "Awaiting reservation for Sales Order\n" +
      "[Reservation Engine] Reserved 2 finished units for Sales Order #SO-1. Status: Reserved - Waiting for Dispatch.\n" +
      "[Reservation Engine] Reserved 3 finished units for Sales Order #SO-1. Status: Reserved - Waiting for Dispatch.";
    expect(getFinishedGoodsReservedQtyFromNotes(notes)).toBe(5);
  });

  it("needs reserve when more units are produced than reserved", () => {
    const notes =
      "[Inventory] Posted 2 finished unit(s) to general unreserved stock.\n\n" +
      "Awaiting reservation for Sales Order — finished goods are ready; reserve units for this order when ready.\n" +
      "[Reservation Engine] Reserved 2 finished units for Sales Order #SO-1. Status: Reserved - Waiting for Dispatch.\n" +
      "[Inventory] Posted 3 finished unit(s) to general unreserved stock.\n\n" +
      "Awaiting reservation for Sales Order — finished goods are ready; reserve units for this order when ready.";

    expect(
      isFinishedGoodsReservedForSalesOrder({
        inventory_reserved_at: new Date().toISOString(),
        job_notes: notes,
        produced_qty: 5,
      })
    ).toBe(false);

    expect(
      jobNeedsReserveForSalesOrder({
        inventory_reserved_at: new Date().toISOString(),
        job_notes: notes,
        produced_qty: 5,
      })
    ).toBe(true);
  });

  it("does not need reserve when produced equals reserved (normal full path)", () => {
    const notes =
      "[Inventory] Posted 5 finished unit(s) to general unreserved stock.\n\n" +
      "Awaiting reservation for Sales Order — finished goods are ready.\n" +
      "[Reservation Engine] Reserved 5 finished units for Sales Order #SO-1. Status: Reserved - Waiting for Dispatch.";

    expect(
      jobNeedsReserveForSalesOrder({
        inventory_reserved_at: new Date().toISOString(),
        job_notes: notes,
        produced_qty: 5,
      })
    ).toBe(false);
  });
});
