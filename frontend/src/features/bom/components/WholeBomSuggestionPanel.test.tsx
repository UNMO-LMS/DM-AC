import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { WholeBomSuggestionPanel } from "./WholeBomSuggestionPanel";
import { bomService } from "../../../api/bomService";

vi.mock("../../../api/bomService", () => ({
  bomService: {
    postWholeBomSuggestion: vi.fn(),
  },
}));

describe("WholeBomSuggestionPanel", () => {
  beforeEach(() => {
    vi.mocked(bomService.postWholeBomSuggestion).mockResolvedValue({
      ok: true,
      itemId: 1,
      requestedAssemblyQty: 36,
      stockIgnoredNote: "On-hand stock is ignored",
      formsWithScrapModel: ["Round Bar"],
      formsWithoutScrapModel: [],
      lineCoverage: [],
      costSplit: { analysedTotal: 24.66, catalogPricedTotal: 0 },
      requested: {
        assemblyQty: 36,
        totalCost: 24.66,
        analysedTotal: 24.66,
        catalogPricedTotal: 0,
        unitCost: 0.69,
        barsAndSheetsToBuy: 1,
        totalCostedScrap: 2,
        totalPhysicalLeftover: 220,
        totalCashOutlay: 22,
        lineEvals: [
          {
            lineKey: "r1",
            bomId: 1,
            componentItemId: 1,
            label: "EN8",
            role: "raw_formula",
            materialForm: "Round Bar",
            pieces: 36,
            piecesPerAssembly: 1,
            stockUnits: 1,
            stockUnitLabel: "bars",
            physicalLeftover: 220,
            physicalLeftoverUnit: "mm",
            costedScrap: 2,
            cashOutlay: 22,
            consumableSurplus: 0,
            lineCost: 24.66,
            unitCost: 0.69,
            includedInTotals: true,
            blocked: false,
            blockReason: null,
          },
        ],
      },
      breakpoints: [
        {
          assemblyQty: 35,
          totalCost: 22.66,
          analysedTotal: 22.66,
          catalogPricedTotal: 0,
          unitCost: 0.65,
          barsAndSheetsToBuy: 1,
          totalCostedScrap: 0,
          totalPhysicalLeftover: 0,
          totalCashOutlay: 20,
        },
        {
          assemblyQty: 36,
          totalCost: 24.66,
          analysedTotal: 24.66,
          catalogPricedTotal: 0,
          unitCost: 0.69,
          barsAndSheetsToBuy: 1,
          totalCostedScrap: 2,
          totalPhysicalLeftover: 220,
          totalCashOutlay: 22,
        },
      ],
      recommendations: {
        recommendedAssemblyQty: 38,
        headline: "You can build up to 35 assemblies with no costed scrap",
        supportingLines: ["Assemblies 36–37 are the expensive band"],
      },
      scrapRanking: [
        {
          lineKey: "r1",
          label: "EN8",
          materialForm: "Round Bar",
          costedScrap: 2,
          assemblyQty: 36,
          pieces: 36,
        },
      ],
    });
  });

  it("visibility: closed by default until Suggestion toggle (AI_PROVIDER=none)", async () => {
    render(
      <WholeBomSuggestionPanel itemId={1} assemblyQty={36} onAssemblyQtyChange={() => {}} />
    );
    expect(bomService.postWholeBomSuggestion).not.toHaveBeenCalled();
    expect(screen.queryByText(/expensive band/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Suggestion — whole BOM/i }));
    await waitFor(() => {
      expect(bomService.postWholeBomSuggestion).toHaveBeenCalled();
    });
    expect(screen.getByText(/expensive band/i)).toBeInTheDocument();
    expect(screen.getByText("35")).toBeInTheDocument();
  });
});
