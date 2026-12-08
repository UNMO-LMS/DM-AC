import type { JobTravelerData } from "../services/jobTravelerService";
import { renderJobTravelerHtmlForTest } from "../utils/jobTravelerPdfGenerator";
import { assertNoForbiddenTravelerMachineCopy } from "../shared/travelerOperationMachineDisplay";

describe("job traveler PDF HTML integration", () => {
  it("completed fixture job has no category/auto-assign copy and shows machines", async () => {
    const data: JobTravelerData = {
      jobId: 9001,
      jobNumber: "9001",
      salesOrderId: 1,
      salesOrderNumber: "SO-TEST",
      customerName: "Test Customer",
      customerPo: "PO-1",
      linkedPurchaseOrders: "—",
      productionDueDate: "01/01/2026",
      priority: "2",
      quantity: 1,
      quantityUom: "Pieces",
      itemCode: "IT#1",
      itemTitle: "Battery",
      itemDescription: "",
      itemNote: "",
      materials: [],
      material: null,
      operations: [
        {
          sequence: 10,
          name: "HANWHA XD38",
          detail: "",
          notes: null,
          setupTimeHms: "00:01:00",
          laborTimeHms: "00:05:00",
          setupMinutes: 1,
          laborMinutes: 5,
          firstOffRequired: false,
        },
        {
          sequence: 20,
          name: "UNASSIGNED",
          detail: "",
          notes: null,
          setupTimeHms: "00:00:00",
          laborTimeHms: "00:02:00",
          setupMinutes: 0,
          laborMinutes: 2,
          firstOffRequired: true,
        },
      ],
      qrUrl: "https://example.com/app/jobs/edit/9001",
      generatedAt: new Date().toISOString(),
    };

    const html = await renderJobTravelerHtmlForTest(data);
    assertNoForbiddenTravelerMachineCopy(html, ["Sliding Head", "Milling Cell"]);
    expect(html).toContain("HANWHA XD38");
    expect(html).toContain("UNASSIGNED");
    expect(html).not.toMatch(/PROOF_AUTO_ASSIGN/i);
    expect(html).not.toMatch(/PROOF_ELIGIBILITY/i);
    expect(html).not.toMatch(/\(auto-assign\)/i);
    expect(html).not.toMatch(/work category/i);
  });
});
