import { describe, expect, it } from "vitest";
import {
  applyGeneralToleranceRuleToLinearRow,
  listGeneralToleranceRuleOptions,
  parseToleranceMagnitude,
} from "./dimensionalGeneralTolerance";

describe("dimensionalGeneralTolerance", () => {
  it("lists parsed title-block rules", () => {
    const options = listGeneralToleranceRuleOptions({
      x_xx: "+/- 0.01",
      x_xxx: "+/- 0.005",
      rawSnippets: [],
    });
    expect(options).toHaveLength(2);
    expect(options[1]?.id).toBe("x_xxx");
  });

  it("parses tolerance magnitude", () => {
    expect(parseToleranceMagnitude("+/- 0.005")).toBe(0.005);
    expect(parseToleranceMagnitude("±0.01")).toBe(0.01);
  });

  it("applies X.XXX rule to a 3-place nominal", () => {
    const options = listGeneralToleranceRuleOptions({ x_xxx: "+/- 0.005", rawSnippets: [] });
    const result = applyGeneralToleranceRuleToLinearRow("2.280", options[0]!);
    expect("error" in result).toBe(false);
    if (!("error" in result)) {
      expect(result.minValue).toBe("2.275");
      expect(result.maxValue).toBe("2.285");
    }
  });
});
