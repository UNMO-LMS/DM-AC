import { loadFinalReportPdfBuffersInOrder } from "../services/dimensionalInspection/dimensionalFinalReportsService";
import { listFinalDimensionalReportsForJob } from "../services/dimensionalInspection/dimensionalFinalReportsService";
import { ensureDimensionalReportPdf } from "../services/dimensionalInspection/dimensionalReportPdfService";
import { DimensionalInspectionError } from "../services/dimensionalInspection/dimensionalInspectionErrors";

jest.mock("../services/dimensionalInspection/dimensionalFinalReportsService", () => {
  const actual = jest.requireActual("../services/dimensionalInspection/dimensionalFinalReportsService");
  return {
    ...actual,
    listFinalDimensionalReportsForJob: jest.fn(),
  };
});

jest.mock("../services/dimensionalInspection/dimensionalReportPdfService", () => ({
  ensureDimensionalReportPdf: jest.fn(),
}));

const listMock = listFinalDimensionalReportsForJob as jest.MockedFunction<
  typeof listFinalDimensionalReportsForJob
>;
const ensureMock = ensureDimensionalReportPdf as jest.MockedFunction<typeof ensureDimensionalReportPdf>;

describe("loadFinalReportPdfBuffersInOrder", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns empty when no version ids", async () => {
    const out = await loadFinalReportPdfBuffersInOrder(1, []);
    expect(out).toEqual([]);
    expect(listMock).not.toHaveBeenCalled();
  });

  it("loads finals in user order (two finals)", async () => {
    listMock.mockResolvedValue([
      {
        versionId: 10,
        versionNo: 1,
        finalizedAt: null,
        pdfGeneratedAt: null,
        displayFileName: "a.pdf",
        pdfPath: "/uploads/a.pdf",
      },
      {
        versionId: 20,
        versionNo: 2,
        finalizedAt: null,
        pdfGeneratedAt: null,
        displayFileName: "b.pdf",
        pdfPath: null,
      },
    ]);
    ensureMock.mockImplementation(async (_job, id) => ({
      buffer: Buffer.from(`pdf-${id}`),
      relativePath: `/uploads/${id}.pdf`,
      absolutePath: `/tmp/${id}.pdf`,
      cached: id === 10,
    }));

    const buffers = await loadFinalReportPdfBuffersInOrder(5, [20, 10]);
    expect(buffers.map((b) => b.toString())).toEqual(["pdf-20", "pdf-10"]);
    expect(ensureMock).toHaveBeenNthCalledWith(1, 5, 20);
    expect(ensureMock).toHaveBeenNthCalledWith(2, 5, 10);
  });

  it("rejects non-final version id", async () => {
    listMock.mockResolvedValue([
      {
        versionId: 10,
        versionNo: 1,
        finalizedAt: null,
        pdfGeneratedAt: null,
        displayFileName: "a.pdf",
        pdfPath: "/uploads/a.pdf",
      },
    ]);
    await expect(loadFinalReportPdfBuffersInOrder(5, [99])).rejects.toBeInstanceOf(
      DimensionalInspectionError
    );
  });

  it("regenerates when pdf_path missing via ensureDimensionalReportPdf", async () => {
    listMock.mockResolvedValue([
      {
        versionId: 20,
        versionNo: 2,
        finalizedAt: null,
        pdfGeneratedAt: null,
        displayFileName: "b.pdf",
        pdfPath: null,
      },
    ]);
    ensureMock.mockResolvedValue({
      buffer: Buffer.from("regenerated"),
      relativePath: "/uploads/new.pdf",
      absolutePath: "/tmp/new.pdf",
      cached: false,
    });

    const buffers = await loadFinalReportPdfBuffersInOrder(5, [20]);
    expect(buffers).toHaveLength(1);
    expect(buffers[0].toString()).toBe("regenerated");
    expect(ensureMock).toHaveBeenCalledWith(5, 20);
  });
});
