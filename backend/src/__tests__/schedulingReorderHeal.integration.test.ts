/**
 * Real-DB integration: manual reorder vs listAll switched-part heal.
 * Run: cd backend && npx jest src/__tests__/schedulingReorderHeal.integration.test.ts --setupFilesAfterEnv=[]
 */
import "reflect-metadata";
import { afterAll, beforeAll, describe, expect, it, jest } from "@jest/globals";
import type { Request, Response } from "express";
import { In, Not } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { JobScheduleAssignment } from "../entity/JobScheduleAssignment";
import { schedulingController } from "../controllers/schedulingController";
import { TaskQueueService } from "../services/taskQueueService";

const MACHINE_ID = 18;
const SWITCHED_ID = 211;
const JOB_442_ID = 275;
const VISIBLE_REORDER_IDS = [275, 211, 269, 210, 262, 266];

type SeqSnapshot = { id: number; sequenceOrder: number | null; queuePosition: number | null };

async function loadMachineQueueIds(): Promise<number[]> {
  await TaskQueueService.buildMachineQueue(MACHINE_ID);
  const repo = AppDataSource.getRepository(JobScheduleAssignment);
  const rows = await repo.find({
    where: {
      machine: { id: MACHINE_ID },
      schedulingStatus: Not(In(["completed", "cancelled"])),
    },
    order: { queuePosition: "ASC", sequenceOrder: "ASC", id: "ASC" },
    relations: ["job"],
  });
  return rows.map((r) => r.id);
}

async function snapshotSequences(): Promise<SeqSnapshot[]> {
  const repo = AppDataSource.getRepository(JobScheduleAssignment);
  const rows = await repo.find({
    where: { machine: { id: MACHINE_ID } },
    select: ["id", "sequenceOrder", "queuePosition"],
  });
  return rows.map((r) => ({
    id: r.id,
    sequenceOrder: r.sequenceOrder,
    queuePosition: r.queuePosition,
  }));
}

async function restoreSequences(snap: SeqSnapshot[]) {
  const repo = AppDataSource.getRepository(JobScheduleAssignment);
  for (const row of snap) {
    await repo.update(
      { id: row.id },
      { sequenceOrder: row.sequenceOrder, queuePosition: row.queuePosition }
    );
  }
  await TaskQueueService.buildMachineQueue(MACHINE_ID);
}

function mockListAllRes(): { res: Response; getBody: () => unknown } {
  let body: unknown;
  const res = {
    setHeader: () => undefined,
    status: () => res,
    json: (payload: unknown) => {
      body = payload;
      return res;
    },
  } as unknown as Response;
  return {
    res,
    getBody: () => body,
  };
}

async function callListAllTwice() {
  const req = { query: { board: "machines" } } as unknown as Request;
  const { res } = mockListAllRes();
  await schedulingController.listAll(req, res);
  await schedulingController.listAll(req, res);
}

describe("scheduling reorder vs listAll heal (integration DB)", () => {
  let initialSnap: SeqSnapshot[] = [];
  let dbReady = false;

  beforeAll(async () => {
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
    }
    const repo = AppDataSource.getRepository(JobScheduleAssignment);
    const a211 = await repo.findOne({ where: { id: SWITCHED_ID }, relations: ["machine"] });
    const a275 = await repo.findOne({ where: { id: JOB_442_ID } });
    if (!a211?.machine?.id || a211.machine.id !== MACHINE_ID) {
      return;
    }
    if (!a275) return;
    dbReady = true;
    initialSnap = await snapshotSequences();
  }, 60000);

  afterAll(async () => {
    if (dbReady && initialSnap.length) {
      await restoreSequences(initialSnap);
    }
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  }, 60000);

  it("reorder 275 above 211 with visible ids; listAll twice keeps 275 first", async () => {
    if (!dbReady) {
      console.warn("Skipping: machine 18 assignments 211/275 not found");
      return;
    }

    await TaskQueueService.reorderQueue(MACHINE_ID, VISIBLE_REORDER_IDS, false, undefined, 0, 0);
    let order = await loadMachineQueueIds();
    expect(order.indexOf(JOB_442_ID)).toBeLessThan(order.indexOf(SWITCHED_ID));

    await callListAllTwice();
    order = await loadMachineQueueIds();
    expect(order.indexOf(JOB_442_ID)).toBeLessThan(order.indexOf(SWITCHED_ID));
  }, 120000);

  it("S2: listAll does not call prependAssignmentToMachineQueue", async () => {
    if (!dbReady) return;
    const spy = jest.spyOn(TaskQueueService, "prependAssignmentToMachineQueue");
    spy.mockClear();
    await callListAllTwice();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  }, 120000);

  it("S1: legacy healSwitchedPartQueuePositions still prepends (repair script only, not listAll)", async () => {
    if (!dbReady) return;
    const { healSwitchedPartQueuePositions } = await import("../services/productionPartSwitchService");
    const spy = jest.spyOn(TaskQueueService, "prependAssignmentToMachineQueue");
    spy.mockClear();
    const healed = await healSwitchedPartQueuePositions();
    if (healed > 0) {
      expect(spy.mock.calls.length).toBe(healed);
    }
    spy.mockRestore();
  }, 60000);

  it("S3: advanceCompletedPartToNextOperation is exported for switch-time prepend path", async () => {
    const { advanceCompletedPartToNextOperation, switchProducedUnitsToNextOperation } = await import(
      "../services/productionPartSwitchService"
    );
    expect(typeof switchProducedUnitsToNextOperation).toBe("function");
    expect(typeof advanceCompletedPartToNextOperation).toBe("function");
  });
});
