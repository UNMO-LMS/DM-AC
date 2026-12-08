import type { EntityManager, Repository } from "typeorm";
import { JobDimensionalPlanRow } from "../entity/JobDimensionalPlanRow";
import { persistRowsWithAssignedRefs } from "../services/dimensionalInspection/dimensionalInspectionPlanService";

function attachTransactionalManager(rowRepo: Repository<JobDimensionalPlanRow>, failAfterStaging = false) {
  let snapshot: JobDimensionalPlanRow[] = [];
  let saveCalls = 0;
  const txRepo = {
    save: jest.fn(async (arg: JobDimensionalPlanRow | JobDimensionalPlanRow[]) => {
      saveCalls += 1;
      const batch = Array.isArray(arg) ? arg : [arg];
      snapshot = batch.map((r) =>
        Object.assign(new JobDimensionalPlanRow(), { ...r, extractionMetaJson: r.extractionMetaJson })
      );
      if (failAfterStaging && saveCalls === 2) {
        throw new Error("simulated failure after staging save");
      }
      return arg;
    }),
  } as unknown as Repository<JobDimensionalPlanRow>;

  const manager = {
    transaction: jest.fn(async (cb: (em: EntityManager) => Promise<void>) => {
      const before = snapshot.map((r) => ({ ...r }));
      try {
        await cb({ getRepository: () => txRepo } as unknown as EntityManager);
      } catch (err) {
        snapshot = before;
        throw err;
      }
    }),
  };

  (rowRepo as unknown as { manager: typeof manager }).manager = manager;
  return { txRepo, snapshot: () => snapshot, saveCalls: () => saveCalls };
}

describe("persistRowsWithAssignedRefs (staging ref restore)", () => {
  it("must not leave rows at 2_000_000+ staging refs after save (regression: job 521 draft 55)", async () => {
    const rowRepo = {} as Repository<JobDimensionalPlanRow>;
    const { snapshot } = attachTransactionalManager(rowRepo, false);

    const rows: JobDimensionalPlanRow[] = [
      Object.assign(new JobDimensionalPlanRow(), {
        planVersionId: 55,
        sortIndex: 0,
        ref: 6,
        dimensionText: "a",
      }),
      Object.assign(new JobDimensionalPlanRow(), {
        planVersionId: 55,
        sortIndex: 1,
        ref: 2,
        dimensionText: "b",
        extractionMetaJson: { balloonRef: 2 },
      }),
    ];

    await persistRowsWithAssignedRefs(rowRepo, rows);

    expect(rows.every((r) => r.ref < 1_000_000)).toBe(true);
    expect(rows.map((r) => r.ref)).toEqual([6, 2]);

    const finalSave = snapshot();
    expect(finalSave.every((r) => r.ref < 1_000_000)).toBe(true);
    expect(finalSave.map((r) => r.ref)).toEqual([6, 2]);
  });

  it("rolls back staging refs when final save fails inside one transaction", async () => {
    const rowRepo = { manager: {} } as Repository<JobDimensionalPlanRow>;
    const { snapshot, saveCalls } = attachTransactionalManager(rowRepo, true);

    const rows: JobDimensionalPlanRow[] = [
      Object.assign(new JobDimensionalPlanRow(), {
        id: 10,
        planVersionId: 55,
        sortIndex: 0,
        ref: 1,
        dimensionText: "a",
      }),
      Object.assign(new JobDimensionalPlanRow(), {
        planVersionId: 55,
        sortIndex: 1,
        ref: 2,
        dimensionText: "b",
      }),
    ];

    await expect(persistRowsWithAssignedRefs(rowRepo, rows)).rejects.toThrow(/simulated failure/);
    expect(saveCalls()).toBe(2);
    const snap = snapshot();
    expect(snap.length).toBe(0);
    expect(rows[0].ref).toBe(1);
    expect(rows[1].ref).toBe(2);
  });
});
