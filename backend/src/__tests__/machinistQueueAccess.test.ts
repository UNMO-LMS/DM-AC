import { computeQueueAccessForAssignment } from "../services/machinistQueueAccessService";
import { isMachineOccupyingAssignment } from "../services/schedulingAssignmentMeta";
import type { JobScheduleAssignment } from "../entity/JobScheduleAssignment";

function mockAssignment(partial: Partial<JobScheduleAssignment> & { id: number }): JobScheduleAssignment {
  return {
    queuePosition: partial.id,
    sequenceOrder: 1,
    notes: null,
    actualOperationStartTime: null,
    setupTimeMinutes: 10,
    ...partial,
    schedulingStatus: partial.schedulingStatus ?? "pending",
    job: partial.job as any,
  } as JobScheduleAssignment;
}

describe("isMachineOccupyingAssignment", () => {
  it("does not occupy when setup is complete and awaiting labor", () => {
    const a = mockAssignment({
      id: 6,
      schedulingStatus: "setup_ready",
      notes: JSON.stringify({ _setupCompletedAt: new Date().toISOString() }),
    } as any);
    expect(isMachineOccupyingAssignment(a)).toBe(false);
  });

  it("occupies when setup is still running on setup_ready", () => {
    const a = mockAssignment({
      id: 7,
      schedulingStatus: "setup_ready",
      notes: null,
    });
    expect(isMachineOccupyingAssignment(a)).toBe(true);
  });
});

describe("computeQueueAccessForAssignment", () => {
  it("allows head job to start labor when another op is setup-complete only", () => {
    const job9 = mockAssignment({
      id: 6,
      schedulingStatus: "setup_ready",
      queuePosition: 2,
      notes: JSON.stringify({ _setupCompletedAt: new Date().toISOString() }),
      job: { job_number: "9.1", id: 9 } as any,
    } as any);
    const job20 = mockAssignment({
      id: 10,
      schedulingStatus: "setup_ready",
      queuePosition: 1,
      notes: JSON.stringify({ _setupCompletedAt: new Date().toISOString() }),
      job: { job_number: "20.1", id: 20 } as any,
    } as any);
    const queue = [job20, job9];
    const access = computeQueueAccessForAssignment(job20, queue, false);
    expect(access.can_start).toBe(true);
    expect(access.is_queue_locked).toBe(false);
  });

  it("allows pending setup when ahead row is setup-complete awaiting labor (machine free)", () => {
    const job9 = mockAssignment({
      id: 6,
      schedulingStatus: "setup_ready",
      queuePosition: 1,
      notes: JSON.stringify({ _setupCompletedAt: new Date().toISOString() }),
      job: { job_number: "9.1", parentJobId: 9 } as any,
    } as any);
    const job20 = mockAssignment({
      id: 10,
      schedulingStatus: "pending",
      queuePosition: 2,
      job: { job_number: "256.1", parentJobId: 256 } as any,
    });
    const access = computeQueueAccessForAssignment(job20, [job9, job20], false);
    expect(access.can_start).toBe(true);
    expect(access.is_queue_locked).toBe(false);
  });

  it("blocks pending when an earlier job is still in setup", () => {
    const job9 = mockAssignment({
      id: 6,
      schedulingStatus: "setup_ready",
      queuePosition: 1,
      notes: null,
      job: { job_number: "9.1", parentJobId: 9 } as any,
    } as any);
    const job20 = mockAssignment({
      id: 10,
      schedulingStatus: "pending",
      queuePosition: 2,
      job: { job_number: "256.1", parentJobId: 256 } as any,
    });
    const access = computeQueueAccessForAssignment(job20, [job9, job20], false);
    expect(access.can_start).toBe(false);
    expect(access.is_queue_locked).toBe(true);
  });

  it("skips routing-locked pending jobs ahead so a ready op can start", () => {
    const lockedAhead = mockAssignment({
      id: 92,
      schedulingStatus: "pending",
      queuePosition: 1,
      job: { job_number: "160.2", parentJobId: 160 } as any,
    });
    const ready = mockAssignment({
      id: 118,
      schedulingStatus: "pending",
      queuePosition: 3,
      job: { job_number: "179.2", parentJobId: 179 } as any,
    });
    const lockedIds = new Set([92]);
    const access = computeQueueAccessForAssignment(ready, [lockedAhead, ready], false, lockedIds);
    expect(access.can_start).toBe(true);
    expect(access.is_queue_locked).toBe(false);
  });

  it("skips multiple routing-locked peers ahead (live queue false-lock regression)", () => {
    const lockedA = mockAssignment({
      id: 92,
      schedulingStatus: "pending",
      queuePosition: 1,
      job: { job_number: "160.2", parentJobId: 160, job_notes: "Sequence: 2" } as any,
    });
    const lockedB = mockAssignment({
      id: 105,
      schedulingStatus: "pending",
      queuePosition: 2,
      job: { job_number: "168.2", parentJobId: 168, job_notes: "Sequence: 2" } as any,
    });
    const ready = mockAssignment({
      id: 118,
      schedulingStatus: "pending",
      queuePosition: 3,
      job: { job_number: "179.2", parentJobId: 179, job_notes: "Sequence: 2" } as any,
    });
    const lockedIds = new Set([92, 105]);
    const access = computeQueueAccessForAssignment(
      ready,
      [lockedA, lockedB, ready],
      false,
      lockedIds
    );
    expect(access.can_start).toBe(true);
    expect(access.is_queue_locked).toBe(false);
    expect(access.is_head_of_queue).toBe(true);
  });

  it("does not queue-lock a routing-locked op behind a later ready job", () => {
    const locked = mockAssignment({
      id: 92,
      schedulingStatus: "pending",
      queuePosition: 1,
      job: { job_number: "160.2" } as any,
    });
    const ready = mockAssignment({
      id: 118,
      schedulingStatus: "pending",
      queuePosition: 2,
      job: { job_number: "179.2" } as any,
    });
    const access = computeQueueAccessForAssignment(locked, [locked, ready], true, new Set([92]));
    expect(access.can_start).toBe(false);
    expect(access.is_queue_locked).toBe(false);
  });

  it("does not lock 451 op 2 against another card of Job 451.2", () => {
    const job = {
      id: 900,
      job_number: "451.2",
      parentJobId: 451,
      job_notes: "Operation: Mill (Sequence: 2)",
    };
    const remainder = mockAssignment({
      id: 10,
      schedulingStatus: "setup_ready",
      queuePosition: 2,
      notes: JSON.stringify({
        _setupCompletedAt: new Date().toISOString(),
        _switchedOutQty: 1,
        _segmentSwitchedAt: new Date().toISOString(),
      }),
      job: job as any,
    } as any);
    const siblingHoldingMachine = mockAssignment({
      id: 11,
      schedulingStatus: "setup_ready",
      queuePosition: 1,
      notes: null,
      job: job as any,
    } as any);

    const access = computeQueueAccessForAssignment(
      remainder,
      [siblingHoldingMachine, remainder],
      false
    );
    expect(access.can_start).toBe(true);
    expect(access.is_queue_locked).toBe(false);
    expect(access.queue_locked_reason).toBeNull();
  });

  it("still locks when a different operation is running on the machine", () => {
    const remainder = mockAssignment({
      id: 10,
      schedulingStatus: "setup_ready",
      notes: JSON.stringify({ _setupCompletedAt: new Date().toISOString(), _switchedOutQty: 1 }),
      job: { id: 900, job_number: "451.2", parentJobId: 451, job_notes: "Sequence: 2" } as any,
    } as any);
    const nextOp = mockAssignment({
      id: 12,
      schedulingStatus: "running",
      actualOperationStartTime: new Date(),
      job: { id: 901, job_number: "451.3", parentJobId: 451, job_notes: "Sequence: 3" } as any,
    } as any);

    const access = computeQueueAccessForAssignment(remainder, [nextOp, remainder], false);
    expect(access.can_start).toBe(false);
    expect(access.is_queue_locked).toBe(true);
    expect(access.queue_locked_reason).toContain("Job 451.3");
  });

  it("blocks OP1 when OP2 switched batch is ahead on the same machine (shared parent job number)", () => {
    const op2Switch = mockAssignment({
      id: 20,
      schedulingStatus: "pending",
      queuePosition: 1,
      productionPartId: 5,
      notes: JSON.stringify({ _switchedPart: true, _switchedPartLabel: "Part A" }),
      job: {
        id: 802,
        job_number: "442",
        parentJobId: 442,
        job_notes: "Operation: Mill (Sequence: 2)",
      } as any,
    } as any);
    const op1 = mockAssignment({
      id: 21,
      schedulingStatus: "pending",
      queuePosition: 2,
      job: {
        id: 801,
        job_number: "442",
        parentJobId: 442,
        job_notes: "Operation: Mill (Sequence: 1)",
      } as any,
    });

    const accessOp1 = computeQueueAccessForAssignment(op1, [op2Switch, op1], false);
    expect(accessOp1.can_start).toBe(false);
    expect(accessOp1.is_queue_locked).toBe(true);

    const accessSwitch = computeQueueAccessForAssignment(op2Switch, [op2Switch, op1], false);
    expect(accessSwitch.can_start).toBe(true);
    expect(accessSwitch.is_queue_locked).toBe(false);
  });

  it("does not let a switched batch jump ahead of an earlier different operation", () => {
    const op1 = mockAssignment({
      id: 30,
      schedulingStatus: "pending",
      queuePosition: 1,
      job: { id: 901, job_number: "442.1", parentJobId: 442, job_notes: "Sequence: 1" } as any,
    });
    const op2Switch = mockAssignment({
      id: 31,
      schedulingStatus: "pending",
      queuePosition: 2,
      productionPartId: 6,
      notes: JSON.stringify({ _switchedPart: true }),
      job: { id: 902, job_number: "442.2", parentJobId: 442, job_notes: "Sequence: 2" } as any,
    } as any);

    const accessSwitch = computeQueueAccessForAssignment(op2Switch, [op1, op2Switch], false);
    expect(accessSwitch.can_start).toBe(false);
    expect(accessSwitch.is_queue_locked).toBe(true);
  });

  it("lets setup-complete head start labor even when a broken job is behind in queue", () => {
    const headAwaitingLabor = mockAssignment({
      id: 284,
      schedulingStatus: "setup_ready",
      queuePosition: 1,
      productionPartId: 12,
      notes: JSON.stringify({ _switchedPart: true, _setupCompletedAt: new Date().toISOString() }),
      job: { id: 946, job_number: "446.2", parentJobId: 446, job_notes: "Sequence: 2" } as any,
    } as any);
    const brokenBehind = mockAssignment({
      id: 275,
      schedulingStatus: "pending",
      queuePosition: 2,
      isSetupBroken: true,
      job: { id: 942, job_number: "442.1", parentJobId: 442, job_notes: "Sequence: 1" } as any,
    } as any);

    const headAccess = computeQueueAccessForAssignment(
      headAwaitingLabor,
      [headAwaitingLabor, brokenBehind],
      false
    );
    expect(headAccess.can_start).toBe(true);
    expect(headAccess.is_queue_locked).toBe(false);

    const behindAccess = computeQueueAccessForAssignment(
      brokenBehind,
      [headAwaitingLabor, brokenBehind],
      false
    );
    expect(behindAccess.can_start).toBe(false);
    expect(behindAccess.is_queue_locked).toBe(true);
    expect(behindAccess.queue_locked_reason).toContain("446.2");
  });

  it("does not queue-lock a completed assignment when another job is next", () => {
    const completed = mockAssignment({
      id: 50,
      schedulingStatus: "completed",
      queuePosition: 1,
      job: { job_number: "204.2", parentJobId: 204 } as any,
    });
    const nextJob = mockAssignment({
      id: 60,
      schedulingStatus: "pending",
      queuePosition: 2,
      job: { job_number: "120.2", parentJobId: 120 } as any,
    });
    const access = computeQueueAccessForAssignment(completed, [completed, nextJob], false);
    expect(access.can_start).toBe(false);
    expect(access.is_queue_locked).toBe(false);
    expect(access.queue_locked_reason).toBeNull();
  });
});
