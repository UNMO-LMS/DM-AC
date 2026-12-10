import { describe, expect, it } from "@jest/globals";
import {
  buildToolingSizeKey,
  buildToolingSizeLabel,
} from "../utils/inventoryV2ToolingKeys";

describe("inventoryV2ToolingKeys", () => {
  it("allows any combination of optional length, diameter, and radius", () => {
    const dims = {
      tool_id: "T-20",
      tooling_subtype: "Turning",
      tooling_length: "40",
      tooling_radius: "50",
      tooling_diameter: "",
    };
    const key = buildToolingSizeKey(dims);
    expect(key).toContain("L40");
    expect(key).toContain("D0");
    expect(key).toContain("R50");
    expect(buildToolingSizeLabel(dims)).toBe("L 40 mm · R 50 mm");
  });

  it("allows size with no dimensions (placeholder row)", () => {
    const dims = {
      tool_id: "T-1",
      tooling_subtype: "Milling",
      tooling_length: "",
      tooling_diameter: "",
      tooling_radius: "",
    };
    expect(buildToolingSizeKey(dims)).toContain("L0|D0|R0");
    expect(buildToolingSizeLabel(dims)).toBe("Default size");
  });

  it("uses inventory name when tool_id is empty for group key", () => {
    const dims = {
      tool_id: "",
      tooling_subtype: "Milling",
      tooling_length: "10",
      tooling_radius: "5",
      item_name: "My Tool",
    };
    const key = buildToolingSizeKey(dims);
    expect(key.startsWith("TL|MY TOOL|MILLING|")).toBe(true);
  });
});
