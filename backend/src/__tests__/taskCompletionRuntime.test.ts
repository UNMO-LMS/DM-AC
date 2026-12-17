import { beforeEach, describe, expect, it, jest } from "@jest/globals";

describe("Bugs 93 & 94: Setup piece credit & manual runtime stop", () => {
  beforeEach(() => {
    jest.resetModules();
    process.env.FO_RUN_PIECE_RULE = "true";
  });

  it("tryAutoFinishZeroRunLabor returns false and never auto-completes qty=1", async () => {
    const { TaskCompletionService } = require("../services/taskCompletionService");
    const res = await TaskCompletionService.tryAutoFinishZeroRunLabor(999, 1);
    expect(res).toBe(false);
  });

  it("credits 1 piece in setup for qty=1 and qty=2 (leaving 2nd for runtime)", () => {
    const { applySetupPieceCreditOnce } = require("../services/foRunPieceCreditService");

    const job1 = { ordered_qty: 1, produced_qty: 0, is_fully_subcontracted: false };
    const assign1 = { assignedQuantity: 1, machine: { category: "Machining" }, notes: null };
    expect(applySetupPieceCreditOnce(assign1, job1)).toBe(true);
    expect(job1.produced_qty).toBe(1);

    const job2 = { ordered_qty: 2, produced_qty: 0, is_fully_subcontracted: false };
    const assign2 = { assignedQuantity: 2, machine: { category: "Machining" }, notes: null };
    expect(applySetupPieceCreditOnce(assign2, job2)).toBe(true);
    expect(job2.produced_qty).toBe(1);
  });

  it("finishSetupAndStartRuntime keeps qty=1 and runtime=0 in running state without auto-completing", async () => {
    const mockAssignment = {
      id: 42,
      schedulingStatus: "setup_ready",
      assignedQuantity: 1,
      estimatedRuntimeMinutes: 2,
      setupTimeMinutes: 5,
      actualSetupStartTime: new Date(Date.now() - 60_000),
      actualOperationStartTime: null as Date | null,
      notes: JSON.stringify({ _setupCompletedAt: new Date().toISOString() }),
      machine: { id: 7, name: "Lathe-1", category: "Machining" },
      job: { id: 10, ordered_qty: 1, produced_qty: 1, item: { salesOrder: { id: 5 } } },
    };

    const mockSave = jest.fn(async (a: any) => a);
    const mockFindOne = jest.fn(async () => mockAssignment);
    const mockFind = jest.fn(async () => []);

    jest.doMock("../config/data-source", () => ({
      AppDataSource: {
        isInitialized: true,
        getRepository: jest.fn(() => ({
          findOne: mockFindOne,
          find: mockFind,
          save: mockSave,
          count: jest.fn(async () => 0),
        })),
        manager: {
          transaction: jest.fn(async (fn: any) =>
            fn({
              findOne: mockFindOne,
              save: mockSave,
              getRepository: jest.fn(() => ({
                findOne: mockFindOne,
                find: mockFind,
                save: mockSave,
                count: jest.fn(async () => 0),
              })),
            })
          ),
        },
      },
    }));
    jest.doMock("../services/workflow/resourceTagAccess", () => ({
      assertUserCanOperateAssignment: jest.fn(async () => undefined),
    }));
    jest.doMock("../services/jobStatusSyncService", () => ({
      JobStatusSyncService: { syncOperationStatus: jest.fn(async () => undefined) },
    }));
    jest.doMock("../services/salesOrderStatusSyncService", () => ({
      SalesOrderStatusSyncService: { syncOnOperationStart: jest.fn(async () => undefined) },
    }));
    jest.doMock("../services/jobStatusNotificationService", () => ({
      JobStatusNotificationService: { broadcastJobStatusChange: jest.fn(async () => undefined) },
    }));

    const { TaskCompletionService } = require("../services/taskCompletionService");
    const completeSpy = jest.spyOn(TaskCompletionService, "completeTask").mockResolvedValue(undefined);

    await TaskCompletionService.finishSetupAndStartRuntime(42);

    expect(mockAssignment.schedulingStatus).toBe("running");
    expect(mockAssignment.actualOperationStartTime).toBeInstanceOf(Date);
    expect(completeSpy).not.toHaveBeenCalled();
  });
});
