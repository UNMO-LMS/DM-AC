import { pickNextOperationAssignment } from "../services/resolveNextMachinistOperation";

describe("pickNextOperationAssignment", () => {
  const remaining = {
    id: 10,
    productionPartId: null as number | null,
    schedulingStatus: "pending",
  };
  const partA = {
    id: 99,
    productionPartId: 5,
    schedulingStatus: "pending",
  };

  it("from remaining OP1 prefers open remaining OP2 over Part A", () => {
    const picked = pickNextOperationAssignment([remaining, partA], null);
    expect(picked?.id).toBe(10);
  });

  it("from remaining OP1 opens active Part A when remaining was cancelled/merged into Part A", () => {
    const cancelledRemaining = {
      id: 10,
      productionPartId: null as number | null,
      schedulingStatus: "cancelled",
      notes: JSON.stringify({ _mergedIntoSwitchedPartAssignmentId: 99 }),
    };
    const picked = pickNextOperationAssignment([cancelledRemaining, partA], null);
    expect(picked?.id).toBe(99);
  });

  it("from Part A prefers matching production part on next op", () => {
    const partAOp3 = {
      id: 100,
      productionPartId: 5,
      schedulingStatus: "pending",
    };
    const remainingOp3 = {
      id: 11,
      productionPartId: null as number | null,
      schedulingStatus: "pending",
    };
    const picked = pickNextOperationAssignment([remainingOp3, partAOp3], 5);
    expect(picked?.id).toBe(100);
  });

  it("from Part A falls back to open remaining template if next op does not share exact part ID", () => {
    const remainingOp3 = {
      id: 11,
      productionPartId: null as number | null,
      schedulingStatus: "pending",
    };
    const otherPart = {
      id: 100,
      productionPartId: 9,
      schedulingStatus: "pending",
    };
    // Rather than returning null and kicking machinist to dashboard, smoothly opens the available card
    const picked = pickNextOperationAssignment([remainingOp3, otherPart], 5);
    expect(picked?.id).toBe(11);
  });

  it("from remaining OP1 prefers open Part A when remaining template is completed/cancelled", () => {
    const completedRemaining = {
      id: 10,
      productionPartId: null as number | null,
      schedulingStatus: "completed",
    };
    const picked = pickNextOperationAssignment([completedRemaining, partA], null);
    expect(picked?.id).toBe(99);
  });

  it("prefers open remaining over a completed Part A", () => {
    const completedPart = {
      id: 99,
      productionPartId: 5,
      schedulingStatus: "completed",
    };
    const picked = pickNextOperationAssignment([remaining, completedPart], null);
    expect(picked?.id).toBe(10);
  });
});
