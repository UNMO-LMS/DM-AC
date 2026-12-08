import {
  isSubcontractAssignmentInProgress,
  subcontractPoDisplayLabel,
} from "../utils/schedulingBoardFilters";

describe("schedulingBoardFilters", () => {
  it("labels subcontract PO states", () => {
    expect(subcontractPoDisplayLabel({ status: "ordered", receivingStatus: "Pending" })).toBe(
      "Subcontract in progress"
    );
    expect(subcontractPoDisplayLabel({ status: "draft", receivingStatus: "Pending" })).toBe(
      "Waiting for PO"
    );
    expect(subcontractPoDisplayLabel({ status: "received", receivingStatus: "Received" })).toBe("Completed");
  });

  it("includes only in-progress subcontract assignments", () => {
    expect(isSubcontractAssignmentInProgress("pending", "Subcontract in progress")).toBe(true);
    expect(isSubcontractAssignmentInProgress("pending", "Awaiting PO approval")).toBe(true);
    expect(isSubcontractAssignmentInProgress("running", "Setup")).toBe(true);
    expect(isSubcontractAssignmentInProgress("completed", "Subcontract in progress")).toBe(false);
    expect(isSubcontractAssignmentInProgress("pending", "Pending subcontract PO")).toBe(true);
    expect(isSubcontractAssignmentInProgress("pending", "Waiting for PO")).toBe(true);
    expect(isSubcontractAssignmentInProgress("pending", "Completed")).toBe(false);
  });
});
