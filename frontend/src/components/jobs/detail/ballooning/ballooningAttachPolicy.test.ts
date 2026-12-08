import { describe, expect, it } from "vitest";
import { shouldDeferForkUntilUpload, shouldPromptExtractionReplace } from "./ballooningAttachFlow";

describe("attach policy (PR2.6)", () => {
  it("draft: file picker without fork defer", () => {
    expect(shouldDeferForkUntilUpload(false)).toBe(false);
  });

  it("final: fork deferred to upload handler (picker still synchronous)", () => {
    expect(shouldDeferForkUntilUpload(true)).toBe(true);
  });

  it("auto-extract when draft has no rows", () => {
    expect(shouldPromptExtractionReplace(0)).toBe(false);
  });

  it("confirm replace when draft already has rows", () => {
    expect(shouldPromptExtractionReplace(4)).toBe(true);
  });
});
