import {
  formatTravelerOperationPdfLines,
  resolveTravelerOperationMachineDisplay,
  assertNoForbiddenTravelerMachineCopy,
} from "../shared/travelerOperationMachineDisplay";

describe("resolveTravelerOperationMachineDisplay", () => {
  it("pending with planned machine uses assignment machine", () => {
    expect(
      resolveTravelerOperationMachineDisplay({
        schedulingStatus: "pending",
        assignedMachineName: "Mazak 1",
        categoryId: 5,
        firstActiveMachineInCategory: "Fallback CNC",
      })
    ).toBe("Mazak 1");
  });

  it("pending without planned machine uses first active machine in category", () => {
    expect(
      resolveTravelerOperationMachineDisplay({
        schedulingStatus: "pending",
        assignedMachineName: null,
        categoryId: 5,
        firstActiveMachineInCategory: "Doosan DNM5700",
      })
    ).toBe("Doosan DNM5700");
  });

  it("pending with empty category returns Unassigned", () => {
    expect(
      resolveTravelerOperationMachineDisplay({
        schedulingStatus: "pending",
        assignedMachineName: null,
        categoryId: 5,
        firstActiveMachineInCategory: null,
      })
    ).toBe("Unassigned");
  });

  it("running uses actual machine on assignment", () => {
    expect(
      resolveTravelerOperationMachineDisplay({
        schedulingStatus: "running",
        assignedMachineName: "Haas VF-2",
        categoryId: 2,
        firstActiveMachineInCategory: "Other",
      })
    ).toBe("Haas VF-2");
  });

  it("completed uses actual machine (ran on second machine)", () => {
    expect(
      resolveTravelerOperationMachineDisplay({
        schedulingStatus: "completed",
        assignedMachineName: "Second Machine Used",
        categoryId: 9,
        firstActiveMachineInCategory: "First In Category",
      })
    ).toBe("Second Machine Used");
  });

  it("fixed machineType routing when pending", () => {
    expect(
      resolveTravelerOperationMachineDisplay({
        schedulingStatus: "pending",
        assignedMachineName: null,
        fixedMachineType: "Doosan DNM5700",
        categoryId: null,
      })
    ).toBe("Doosan DNM5700");
  });

  it("category-only pending never returns category name copy", () => {
    const label = resolveTravelerOperationMachineDisplay({
      schedulingStatus: "pending",
      assignedMachineName: null,
      categoryId: 3,
      firstActiveMachineInCategory: "Sliding Head 1",
    });
    expect(label).toBe("Sliding Head 1");
    expect(label.toLowerCase()).not.toContain("auto-assign");
    expect(label.toLowerCase()).not.toContain("work category");
  });

  it("mixed: completed without machine name falls back to fixed type then first in category", () => {
    expect(
      resolveTravelerOperationMachineDisplay({
        schedulingStatus: "completed",
        assignedMachineName: null,
        fixedMachineType: "Fixed Mill",
        categoryId: 1,
        firstActiveMachineInCategory: "Cat Machine",
      })
    ).toBe("Fixed Mill");
  });
});

describe("formatTravelerOperationPdfLines", () => {
  it("uses machine as PDF title, not operation/category codes", () => {
    const { name, detail } = formatTravelerOperationPdfLines({
      operationName: "PROOF_AUTO_ASSIGN",
      machineDisplay: "Hanwha XD38",
    });
    expect(name).toBe("HANWHA XD38");
    expect(detail).toBe("");
    assertNoForbiddenTravelerMachineCopy(`${name} ${detail}`, ["Proof Auto Assign"]);
    expect(`${name} ${detail}`).not.toContain("PROOF_AUTO_ASSIGN");
  });

  it("shows friendly operation name in detail when distinct from machine", () => {
    const { name, detail } = formatTravelerOperationPdfLines({
      operationName: "Deburr",
      machineDisplay: "Doosan DNM5700",
    });
    expect(name).toBe("DOOSAN DNM5700");
    expect(detail).toBe("Deburr");
    assertNoForbiddenTravelerMachineCopy(`${name} ${detail}`);
  });

  it("never includes forbidden tokens in typical output", () => {
    const { name, detail } = formatTravelerOperationPdfLines({
      operationName: "Mill Op",
      machineDisplay: "Doosan DNM5700",
    });
    assertNoForbiddenTravelerMachineCopy(`${name} ${detail}`);
    expect(name).toBe("DOOSAN DNM5700");
  });
});
