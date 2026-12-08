import { describe, expect, it } from "vitest";
import {
  shouldShowPerLineBomSuggestion,
  shouldShowRootBomSuggestion,
} from "./bomSuggestionVisibility";

describe("bomSuggestionVisibility", () => {
  it("visibility: root suggestion closed gate — not on exploded or nested rows", () => {
    expect(
      shouldShowRootBomSuggestion({
        rawMaterialPickerV2: true,
        isExplodedView: false,
      })
    ).toBe(true);
    expect(
      shouldShowRootBomSuggestion({
        rawMaterialPickerV2: true,
        isExplodedView: true,
      })
    ).toBe(false);
    expect(
      shouldShowRootBomSuggestion({
        rawMaterialPickerV2: true,
        isExplodedView: false,
        isNestedBomRow: true,
      })
    ).toBe(false);
  });

  it("visibility: per-line suggestion not on exploded view", () => {
    expect(
      shouldShowPerLineBomSuggestion({
        isExplodedView: false,
        isFormulaFormRow: true,
      })
    ).toBe(true);
    expect(
      shouldShowPerLineBomSuggestion({
        isExplodedView: true,
        isFormulaFormRow: true,
      })
    ).toBe(false);
  });
});
