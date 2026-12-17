import { describe, expect, it } from "vitest";
import {
  EXTRACTION_REPLACE_MESSAGE,
  shouldPromptExtractionReplace,
} from "./ballooningAttachFlow";

describe("re-extraction replace policy", () => {
  it("no prompt on empty draft", () => {
    expect(shouldPromptExtractionReplace(0)).toBe(false);
  });

  it("prompt when rows exist (replace path)", () => {
    expect(shouldPromptExtractionReplace(6)).toBe(true);
  });

  it("warns that manual balloon edits will be replaced", () => {
    expect(EXTRACTION_REPLACE_MESSAGE.toLowerCase()).toContain("manual balloon");
    expect(EXTRACTION_REPLACE_MESSAGE.toLowerCase()).toContain("renumber");
  });

  it("cancel leaves rows unchanged (caller does not invoke startExtract)", () => {
    let started = false;
    const rowCount = 4;
    if (shouldPromptExtractionReplace(rowCount)) {
      /* user cancelled — no start */
    } else {
      started = true;
    }
    expect(started).toBe(false);
  });
});
