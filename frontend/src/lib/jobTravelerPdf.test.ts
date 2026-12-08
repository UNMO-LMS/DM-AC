import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("./downloadBlob", () => ({
  downloadBlobFromApi: vi.fn(),
}));

import { downloadJobTravelerPdf } from "./jobTravelerPdf";
import { downloadBlobFromApi } from "./downloadBlob";

describe("downloadJobTravelerPdf", () => {
  beforeEach(() => {
    vi.mocked(downloadBlobFromApi).mockReset();
  });

  it("downloads traveler only when no finals selected", async () => {
    await downloadJobTravelerPdf(42);
    expect(downloadBlobFromApi).toHaveBeenCalledWith("/api/jobs/42/traveler/pdf", undefined);
  });

  it("passes appendVersionIds in order", async () => {
    await downloadJobTravelerPdf(42, { appendVersionIds: [3, 1] });
    expect(downloadBlobFromApi).toHaveBeenCalledWith(
      "/api/jobs/42/traveler/pdf?appendVersionIds=3%2C1",
      undefined
    );
  });

  it("omits query when empty selection", async () => {
    await downloadJobTravelerPdf(42, { appendVersionIds: [] });
    expect(downloadBlobFromApi).toHaveBeenCalledWith("/api/jobs/42/traveler/pdf", undefined);
  });
});
