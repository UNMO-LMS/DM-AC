import { previewKindFromName } from "../services/jobAttachmentUnity";

describe("unified attachments dimensional_report", () => {
  it("treats SI-QC-043 report labels as pdf previews", () => {
    const label = "SI-QC-043 Inspection Report - JOB-1 - IT-1 - v1 - 2026-01-01.pdf";
    expect(previewKindFromName(label)).toBe("pdf");
  });
});
