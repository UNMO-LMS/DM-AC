import {
  isMachineEligibleForCategoryAutoAssign,
  pickMachineFromCategoryCandidates,
  type CategoryMachineCandidate,
} from "../services/machineCategoryAutoAssignService";
import { Machine } from "../entity/Machine";

describe("pickMachineFromCategoryCandidates", () => {
  const base = (partial: Partial<CategoryMachineCandidate>): CategoryMachineCandidate => ({
    id: 1,
    hourlyRate: 50,
    pendingCount: 0,
    busy: false,
    eligible: true,
    ...partial,
  });

  it("a) prefers a FREE machine (0 pending, not busy) over a busy one → XP26", () => {
    const pick = pickMachineFromCategoryCandidates([
      base({ id: 26, pendingCount: 0, busy: false }),
      base({ id: 38, pendingCount: 0, busy: true }),
    ]);
    expect(pick?.machineId).toBe(26);
    expect(pick?.reason).toBe("free");
  });

  it("b) when no FREE machines, picks fewest pending (XP26:4 vs XP38:5 → XP26)", () => {
    const pick = pickMachineFromCategoryCandidates([
      base({ id: 26, pendingCount: 4, busy: true }),
      base({ id: 38, pendingCount: 5, busy: true }),
    ]);
    expect(pick?.machineId).toBe(26);
    expect(pick?.reason).toBe("min_pending");
  });

  it("c) equal pending → lowest hourly rate, then lowest machine id", () => {
    const byRate = pickMachineFromCategoryCandidates([
      base({ id: 38, pendingCount: 3, hourlyRate: 60, busy: true }),
      base({ id: 26, pendingCount: 3, hourlyRate: 45, busy: true }),
    ]);
    expect(byRate?.machineId).toBe(26);

    const byId = pickMachineFromCategoryCandidates([
      base({ id: 38, pendingCount: 3, hourlyRate: 45, busy: true }),
      base({ id: 26, pendingCount: 3, hourlyRate: 45, busy: true }),
    ]);
    expect(byId?.machineId).toBe(26);
  });

  it("h) XP26 idle with 5 pending, XP38 running with 0 pending → XP38 (min pending, neither FREE)", () => {
    const pick = pickMachineFromCategoryCandidates([
      base({ id: 26, pendingCount: 5, busy: false }),
      base({ id: 38, pendingCount: 0, busy: true }),
    ]);
    expect(pick?.machineId).toBe(38);
    expect(pick?.reason).toBe("min_pending");
  });

  it("i) XP26 idle with 0 pending, XP38 running → XP26 (FREE)", () => {
    const pick = pickMachineFromCategoryCandidates([
      base({ id: 26, pendingCount: 0, busy: false }),
      base({ id: 38, pendingCount: 0, busy: true }),
    ]);
    expect(pick?.machineId).toBe(26);
    expect(pick?.reason).toBe("free");
  });

  it("j) every machine has pending cards, none running → fewest pending wins", () => {
    const pick = pickMachineFromCategoryCandidates([
      base({ id: 38, pendingCount: 8, busy: false }),
      base({ id: 26, pendingCount: 2, busy: false }),
      base({ id: 40, pendingCount: 5, busy: false }),
    ]);
    expect(pick?.machineId).toBe(26);
    expect(pick?.reason).toBe("min_pending");
  });

  it("idle machine with queued cards is NOT treated as FREE even with no running job", () => {
    const pick = pickMachineFromCategoryCandidates([
      base({ id: 26, pendingCount: 1, busy: false }),
      base({ id: 38, pendingCount: 0, busy: false }),
    ]);
    expect(pick?.machineId).toBe(38);
    expect(pick?.reason).toBe("free");
  });

  it("returns null when no eligible machines", () => {
    expect(
      pickMachineFromCategoryCandidates([base({ id: 1, eligible: false })])
    ).toBeNull();
  });
});

describe("isMachineEligibleForCategoryAutoAssign", () => {
  it("f) excludes maintenance status and open breakdown", () => {
    const maintenance = { category: "machine", status: "maintenance", isActive: true } as Machine;
    expect(isMachineEligibleForCategoryAutoAssign(maintenance)).toBe(false);

    const breakdown = {
      category: "machine",
      status: "active",
      isActive: true,
      activeBreakdown: {
        status: "open" as const,
        id: "1",
        title: "Down",
        severity: "critical",
        description: "",
        reportedByUserId: null,
        reportedByName: null,
        reportedAt: "",
        sourceAssignmentId: 1,
        sourceJobId: null,
      },
    } as Machine;
    expect(isMachineEligibleForCategoryAutoAssign(breakdown)).toBe(false);
  });

  it("excludes process/subcontractor rows", () => {
    expect(
      isMachineEligibleForCategoryAutoAssign({ category: "process", status: "active", isActive: true } as Machine)
    ).toBe(false);
  });
});
