import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { JobScheduleAssignment } from "../entity/JobScheduleAssignment";

const runSwitchTestTransaction = async (fn: (m: any) => Promise<void>) => {
  const stores = (global as any).__switchTestStores;
  if (!stores) throw new Error("switch test stores not initialized");
  const manager = {
    getRepository: (entity: any) => {
      const name = entity?.name || entity;
      if (name === "JobScheduleAssignment") return stores.assignmentRepo;
      if (name === "JobProductionPart") return stores.partRepo;
      if (name === "SalesOrderItemJob") return stores.jobRepo;
      return {};
    },
    save: jest.fn(async (e: any) => e),
  };
  await fn(manager);
};

jest.mock("../config/data-source", () => ({
  AppDataSource: {
    getRepository: jest.fn(),
    manager: {
      transaction: (fn: (m: any) => Promise<void>) => runSwitchTestTransaction(fn),
    },
  },
}));

jest.mock("../services/resolveNextMachinistOperation", () => ({
  resolveNextMachinistOperation: jest.fn(),
}));

const mockTimerRuntimeSec = { value: 600 };
jest.mock("../services/taskTimerService", () => ({
  TaskTimerService: {
    getTaskTimerInfo: jest.fn(async () => ({
      runtime_elapsed_seconds: mockTimerRuntimeSec.value,
      runtime_total_seconds: 600,
    })),
  },
}));

jest.mock("../services/taskQueueService", () => ({
  TaskQueueService: {
    prependAssignmentToMachineQueue: jest.fn(async () => undefined),
  },
}));

jest.mock("../services/workflow/resourceTagAccess", () => ({
  resolveResponsibleUserIdForMachine: jest.fn(async () => 1),
}));

const { AppDataSource } = require("../config/data-source");
const { resolveNextMachinistOperation } = require("../services/resolveNextMachinistOperation");
const {
  pickMergeableSwitchedTarget,
  pickConsolidationTargetForRemainingTemplate,
  consolidateMergeableSwitchedCardsOnOp,
  consolidateRemainingIntoUntouchedSwitchedBatch,
  switchProducedUnitsToNextOperation,
  isMergeableSwitchedPartCard,
} = require("../services/productionPartSwitchService");

function switchedCard(
  partial: Partial<JobScheduleAssignment> & { id: number; productionPartId: number }
): JobScheduleAssignment {
  return {
    schedulingStatus: "pending",
    actualOperationStartTime: null,
    isSetupBroken: false,
    assignedQuantity: 1,
    estimatedRuntimeMinutes: 10,
    notes: JSON.stringify({ _switchedPart: true, _productionPartTag: "SWITCHED PART" }),
    machine: { id: 1 },
    ...partial,
  } as JobScheduleAssignment;
}

function remainingTemplate(partial: Partial<JobScheduleAssignment> & { id: number }): JobScheduleAssignment {
  return {
    productionPartId: null,
    schedulingStatus: "pending",
    actualOperationStartTime: null,
    assignedQuantity: 2,
    estimatedRuntimeMinutes: 20,
    notes: JSON.stringify({ _remainingAfterPartialSwitch: true }),
    machine: { id: 1 },
    ...partial,
  } as JobScheduleAssignment;
}

describe("production switch scenario — merge rules", () => {
  it("folds a fresh main-line switch into an existing same-machine switched batch on the next op", () => {
    const existingOnOp2 = switchedCard({
      id: 201,
      productionPartId: 10,
      assignedQuantity: 1,
      isSetupBroken: true,
      notes: JSON.stringify({
        _switchedPart: true,
        _productionPartTag: "SWITCHED PART",
        _breakProducedQty: 0,
      }),
    });
    expect(isMergeableSwitchedPartCard(existingOnOp2)).toBe(true);
    const target = pickConsolidationTargetForRemainingTemplate([existingOnOp2], 1);
    expect(target?.id).toBe(201);
  });

  it("merges only when continuing the same production part id", () => {
    const batchA = switchedCard({ id: 201, productionPartId: 10, assignedQuantity: 1 });
    const batchB = switchedCard({ id: 202, productionPartId: 11, assignedQuantity: 1 });
    expect(
      pickMergeableSwitchedTarget([batchA, batchB], { sourcePartId: 10, preferMachineId: 1 })?.id
    ).toBe(201);
    expect(
      pickMergeableSwitchedTarget([batchA, batchB], { sourcePartId: 11, preferMachineId: 1 })?.id
    ).toBe(202);
  });
});

describe("production switch scenario — consolidate on next op", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockTimerRuntimeSec.value = 600;
  });

  it("folds two untouched switched batches on op3 into one card (5-unit job, early switch + advance)", async () => {
    const assignments: JobScheduleAssignment[] = [
      switchedCard({ id: 301, productionPartId: 1, assignedQuantity: 1, estimatedRuntimeMinutes: 5 }),
      switchedCard({ id: 302, productionPartId: 2, assignedQuantity: 1, estimatedRuntimeMinutes: 5 }),
    ];
    const parts = [
      { id: 1, quantity: 1, status: "waiting", partLabel: "Part A" },
      { id: 2, quantity: 1, status: "waiting", partLabel: "Part B" },
    ];

    const assignmentRepo = {
      find: jest.fn(async () => assignments),
      save: jest.fn(async (row: JobScheduleAssignment) => {
        const idx = assignments.findIndex((a) => a.id === row.id);
        if (idx >= 0) assignments[idx] = { ...assignments[idx], ...row };
        return row;
      }),
    };
    const partRepo = {
      findOne: jest.fn(async ({ where }: { where: { id: number } }) =>
        parts.find((p) => p.id === where.id) || null
      ),
      save: jest.fn(async (p: any) => {
        const idx = parts.findIndex((x) => x.id === p.id);
        if (idx >= 0) parts[idx] = { ...parts[idx], ...p };
        return p;
      }),
    };

    (AppDataSource.getRepository as jest.Mock).mockImplementation((entity: any) => {
      const name = entity?.name || entity;
      if (name === "JobScheduleAssignment") return assignmentRepo;
      if (name === "JobProductionPart") return partRepo;
      return {};
    });

    const mergedQty = await consolidateMergeableSwitchedCardsOnOp(9003);
    expect(mergedQty).toBe(1);

    const active = assignments.filter(
      (a) => !["completed", "cancelled"].includes(String(a.schedulingStatus).toLowerCase())
    );
    expect(active).toHaveLength(1);
    expect(active[0].id).toBe(301);
    expect(active[0].assignedQuantity).toBe(2);
    expect(parts[0].quantity).toBe(2);
    expect(parts[1].status).toBe("completed");
    expect(assignments.find((a) => a.id === 302)?.schedulingStatus).toBe("cancelled");
  });

  it("merges remaining template qty into untouched switched batch when prior op closes", async () => {
    const assignments: JobScheduleAssignment[] = [
      switchedCard({ id: 401, productionPartId: 5, assignedQuantity: 1, estimatedRuntimeMinutes: 10 }),
      remainingTemplate({ id: 402, assignedQuantity: 2, estimatedRuntimeMinutes: 20 }),
    ];
    const parts = [{ id: 5, quantity: 1, status: "waiting", partLabel: "Part A" }];

    const assignmentRepo = {
      find: jest.fn(async () => assignments),
      save: jest.fn(async (row: JobScheduleAssignment) => {
        const idx = assignments.findIndex((a) => a.id === row.id);
        if (idx >= 0) assignments[idx] = { ...assignments[idx], ...row };
        return row;
      }),
    };
    const partRepo = {
      findOne: jest.fn(async ({ where }: { where: { id: number } }) =>
        parts.find((p) => p.id === where.id) || null
      ),
      save: jest.fn(async (p: any) => {
        const idx = parts.findIndex((x) => x.id === p.id);
        if (idx >= 0) parts[idx] = { ...parts[idx], ...p };
        return p;
      }),
    };

    (AppDataSource.getRepository as jest.Mock).mockImplementation((entity: any) => {
      const name = entity?.name || entity;
      if (name === "JobScheduleAssignment") return assignmentRepo;
      if (name === "JobProductionPart") return partRepo;
      return {};
    });

    const moved = await consolidateRemainingIntoUntouchedSwitchedBatch(9002);
    expect(moved).toBe(2);
    expect(assignments.find((a) => a.id === 401)?.assignedQuantity).toBe(3);
    expect(assignments.find((a) => a.id === 402)?.schedulingStatus).toBe("cancelled");
    expect(parts[0].quantity).toBe(3);
  });

  it("does not inflate downstream switched card qty from origin-op switch ledger", async () => {
    const { reconcileSwitchedPartQuantitiesForProductionJob } = require("../services/productionPartSwitchService");
    const partRepo = {
      find: jest.fn(async () => [
        {
          id: 31,
          parentJobId: 454,
          fromOperationJobId: 455,
          currentOperationJobId: 456,
          quantity: 4,
          status: "waiting",
        },
      ]),
      save: jest.fn(async (p: any) => p),
    };
    const assignmentRepo = {
      find: jest.fn(async () => [
        {
          id: 298,
          productionPartId: 31,
          assignedQuantity: 4,
          schedulingStatus: "pending",
          estimatedRuntimeMinutes: 4,
          job: { id: 456 },
          notes: JSON.stringify({ _switchedPart: true, _switchedOutQty: 3 }),
        },
      ]),
      save: jest.fn(async (row: any) => row),
    };
    const jobRepo = {
      findOne: jest.fn(async () => ({ id: 455, ordered_qty: 10 })),
    };

    (AppDataSource.getRepository as jest.Mock).mockImplementation((entity: any) => {
      const name = entity?.name || entity;
      if (name === "JobProductionPart") return partRepo;
      if (name === "JobScheduleAssignment") return assignmentRepo;
      if (name === "SalesOrderItemJob") return jobRepo;
      return { find: jest.fn(async () => []), findOne: jest.fn(async () => null) };
    });

    const fixes = await reconcileSwitchedPartQuantitiesForProductionJob(454);
    expect(assignmentRepo.save).not.toHaveBeenCalled();
    expect(fixes).toBe(0);
  });

  it("does not fold next-op main backlog into switched batch after partial switch (job 454 class bug)", async () => {
    const assignments: JobScheduleAssignment[] = [
      switchedCard({ id: 501, productionPartId: 5, assignedQuantity: 1, estimatedRuntimeMinutes: 10 }),
      {
        id: 502,
        productionPartId: null,
        schedulingStatus: "pending",
        actualOperationStartTime: null,
        assignedQuantity: 9,
        estimatedRuntimeMinutes: 90,
        notes: JSON.stringify({
          _remainingAfterPartialSwitch: true,
          _switchedOutToPartQty: 1,
        }),
        machine: { id: 1 },
      } as JobScheduleAssignment,
    ];
    const parts = [{ id: 5, quantity: 1, status: "waiting", partLabel: "Part A" }];

    const assignmentRepo = {
      find: jest.fn(async () => assignments),
      save: jest.fn(async (row: JobScheduleAssignment) => row),
    };
    const partRepo = {
      findOne: jest.fn(async ({ where }: { where: { id: number } }) =>
        parts.find((p) => p.id === where.id) || null
      ),
      save: jest.fn(async (p: any) => p),
    };

    (AppDataSource.getRepository as jest.Mock).mockImplementation((entity: any) => {
      const name = entity?.name || entity;
      if (name === "JobScheduleAssignment") return assignmentRepo;
      if (name === "JobProductionPart") return partRepo;
      return {};
    });

    const moved = await consolidateRemainingIntoUntouchedSwitchedBatch(9002);
    expect(moved).toBe(0);
    expect(assignments.find((a) => a.id === 501)?.assignedQuantity).toBe(1);
    expect(assignments.find((a) => a.id === 502)?.assignedQuantity).toBe(9);
  });
});

describe("production switch scenario — simulated 5-unit job (OP1 → OP2 switches)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockTimerRuntimeSec.value = 60;

    const op1Job = {
      id: 501,
      job_type: "Scheduling",
      parentJobId: 500,
      ordered_qty: 5,
      estimated_runtime_minutes: 50,
      produced_qty: 0,
    };
    const op2Job = {
      id: 502,
      job_type: "Scheduling",
      parentJobId: 500,
      ordered_qty: 5,
      estimated_runtime_minutes: 50,
      produced_qty: 0,
    };
    const op3Job = {
      id: 503,
      job_type: "Scheduling",
      parentJobId: 500,
      ordered_qty: 5,
      estimated_runtime_minutes: 5,
      produced_qty: 0,
    };
    const parentJob = { id: 500, job_type: "Production", ordered_qty: 5, produced_qty: 0, status: "Active" };

    let nextPartId = 1;
    let nextAssignmentId = 1000;
    const parts: any[] = [];
    const assignments: any[] = [
      {
        id: 100,
        job: op1Job,
        machine: { id: 1 },
        assignedQuantity: 5,
        estimatedRuntimeMinutes: 5,
        schedulingStatus: "running",
        productionPartId: null,
        notes: JSON.stringify({ _runtimeActualSeconds: 0 }),
        actualOperationStartTime: new Date(),
      },
      {
        id: 200,
        job: op2Job,
        machine: { id: 2 },
        assignedQuantity: 5,
        estimatedRuntimeMinutes: 5,
        schedulingStatus: "pending",
        productionPartId: null,
        notes: null,
      },
    ];

    const assignmentRepo = {
      find: jest.fn(async (opts: any) => {
        if (opts?.where?.job?.id) {
          return assignments
            .filter((a) => a.job.id === opts.where.job.id)
            .map((a) => ({ ...a, machine: a.machine, job: a.job }));
        }
        return assignments.map((a) => ({ ...a, machine: a.machine, job: a.job }));
      }),
      findOne: jest.fn(async (opts: any) => {
        if (opts?.where?.id) {
          const one = assignments.find((a) => a.id === opts.where.id);
          return one ? { ...one, job: one.job, machine: one.machine } : null;
        }
        return null;
      }),
      create: jest.fn((row: any) => ({ ...row, id: ++nextAssignmentId })),
      save: jest.fn(async (row: any) => {
        const idx = assignments.findIndex((a) => a.id === row.id);
        if (idx >= 0) assignments[idx] = { ...assignments[idx], ...row };
        else assignments.push(row);
        return row;
      }),
    };

    const partRepo = {
      count: jest.fn(async () => parts.length),
      create: jest.fn((row: any) => ({ ...row, id: ++nextPartId })),
      findOne: jest.fn(async ({ where }: any) => parts.find((p) => p.id === where.id) || null),
      save: jest.fn(async (p: any) => {
        const idx = parts.findIndex((x) => x.id === p.id);
        if (idx >= 0) parts[idx] = { ...parts[idx], ...p };
        else parts.push(p);
        return p;
      }),
    };

    const jobRepo = {
      findOne: jest.fn(async ({ where }: any) => {
        if (where.id === 500) return parentJob;
        if (where.id === 501) return op1Job;
        if (where.id === 502) return op2Job;
        if (where.id === 503) return op3Job;
        return null;
      }),
    };

    (resolveNextMachinistOperation as jest.Mock).mockImplementation(async (assignment: any) => {
      if (assignment.job?.id === 501) {
        return { job_id: 502, assignment_id: 200, operation_name: "OP2", is_subcontracted: false };
      }
      return null;
    });

    (AppDataSource.getRepository as jest.Mock).mockImplementation((entity: any) => {
      const name = entity?.name || entity;
      if (name === "JobScheduleAssignment") return assignmentRepo;
      if (name === "JobProductionPart") return partRepo;
      if (name === "SalesOrderItemJob") return jobRepo;
      return {};
    });

    (global as any).__switchTestStores = { assignmentRepo, partRepo, jobRepo, assignments, parts };
  });

  it("two main-line switches from OP1 fold into one OP2 card when setup never ran (Part B/C fix)", async () => {
    const stores = (global as any).__switchTestStores;

    const first = await switchProducedUnitsToNextOperation(100, 1, 7);
    if (!first.ok) throw new Error(first.error || "first switch failed");
    expect(first.ok).toBe(true);
    expect(first.merged).toBe(false);

    const op2Switched = stores.assignments.filter(
      (a: any) => a.job.id === 502 && a.productionPartId != null
    );
    expect(op2Switched).toHaveLength(1);
    expect(op2Switched[0].assignedQuantity).toBe(1);

    stores.assignments.find((a: any) => a.id === 100).schedulingStatus = "paused";
    stores.assignments.find((a: any) => a.id === 100).notes = JSON.stringify({
      _switchedOutQty: 1,
      _breakProducedQty: 2,
      _runtimeActualSeconds: 0,
      _historicLaborSeconds: 600,
      _setupCompletedAt: new Date().toISOString(),
    });
    mockTimerRuntimeSec.value = 60;

    const second = await switchProducedUnitsToNextOperation(100, 1, 7);
    expect(second.ok).toBe(true);
    expect(second.merged).toBe(true);

    const op2SwitchedAfter = stores.assignments.filter(
      (a: any) =>
        a.job.id === 502 &&
        a.productionPartId != null &&
        !["cancelled", "completed"].includes(String(a.schedulingStatus).toLowerCase())
    );
    expect(op2SwitchedAfter).toHaveLength(1);
    expect(op2SwitchedAfter[0].assignedQuantity).toBe(2);
  });

  it("when OP1 is completed, folds remaining template into OP2 Part A and dissolves Part A back to OP2", async () => {
    const stores = (global as any).__switchTestStores;

    const first = await switchProducedUnitsToNextOperation(100, 1, 7);
    expect(first.ok).toBe(true);

    stores.assignments.find((a: any) => a.id === 100).schedulingStatus = "paused";
    stores.assignments.find((a: any) => a.id === 100).notes = JSON.stringify({
      _switchedOutQty: 1,
      _breakProducedQty: 2,
      _runtimeActualSeconds: 0,
      _historicLaborSeconds: 600,
    });
    mockTimerRuntimeSec.value = 60;

    const second = await switchProducedUnitsToNextOperation(100, 1, 7);
    expect(second.ok).toBe(true);

    const op2Template = stores.assignments.find((a: any) => a.id === 200);
    expect(op2Template.assignedQuantity).toBe(3);
    const op2PartA = stores.assignments.find(
      (a: any) => a.job.id === 502 && a.productionPartId != null && a.schedulingStatus !== "cancelled"
    );
    expect(op2PartA.assignedQuantity).toBe(2);

    const op1Assignment = stores.assignments.find((a: any) => a.id === 100);
    op1Assignment.schedulingStatus = "completed";

    const { maybeConsolidateNextOpAfterPriorOpFinished } = require("../services/productionPartSwitchService");
    await maybeConsolidateNextOpAfterPriorOpFinished(op1Assignment);

    const op2TemplateAfter = stores.assignments.find((a: any) => a.id === 200);
    expect(op2TemplateAfter.schedulingStatus).toBe("cancelled");
    expect(op2TemplateAfter.assignedQuantity).toBe(0);

    const op2PartAAfter = stores.assignments.find((a: any) => a.id === op2PartA.id);
    expect(op2PartAAfter.assignedQuantity).toBe(5);
    expect(op2PartAAfter.productionPartId).toBeNull();
    const meta = JSON.parse(op2PartAAfter.notes);
    expect(meta._switchedPart).toBeUndefined();
    expect(meta._switchedPartLabel).toBeUndefined();
  });

  it("when breaking OP1 and switching, preserves isSetupBroken and does not stamp setupCompletedAt", async () => {
    const stores = (global as any).__switchTestStores;
    const op1 = stores.assignments.find((a: any) => a.id === 100);
    op1.schedulingStatus = "pending";
    op1.isSetupBroken = true;
    op1.notes = JSON.stringify({
      _brokenAt: new Date().toISOString(),
      _historicSetupSeconds: 120,
      _breakProducedQty: 1,
    });
    mockTimerRuntimeSec.value = 0;

    const res = await switchProducedUnitsToNextOperation(100, 1, 7);
    expect(res.ok).toBe(true);
    expect(op1.isSetupBroken).toBe(true);
    expect(op1.schedulingStatus).toBe("pending");
    const meta = JSON.parse(op1.notes);
    expect(meta._setupCompletedAt).toBeUndefined();
  });

  it("same production part id reuses the existing next-op switched card (merge target)", () => {
    const existingOnOp3 = switchedCard({ id: 501, productionPartId: 7, assignedQuantity: 1 });
    const target = pickMergeableSwitchedTarget([existingOnOp3], {
      sourcePartId: 7,
      preferMachineId: 3,
    });
    expect(target?.id).toBe(501);
  });
});
