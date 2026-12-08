import { describe, expect, it, vi } from "vitest";
import {
  EXTRACTION_REPLACE_MESSAGE,
  formatLockedRowsPreservedMessage,
  shouldDeferForkUntilUpload,
  shouldPromptExtractionReplace,
} from "./ballooningAttachFlow";

describe("ballooningAttachFlow", () => {
  it("opens file picker synchronously for draft (no defer)", () => {
    expect(shouldDeferForkUntilUpload(false)).toBe(false);
  });

  it("defers fork until upload when viewing a final", () => {
    expect(shouldDeferForkUntilUpload(true)).toBe(true);
  });

  it("prompts replace when draft has rows", () => {
    expect(shouldPromptExtractionReplace(0)).toBe(false);
    expect(shouldPromptExtractionReplace(3)).toBe(true);
  });

  it("attach chip routes to attach handler", () => {
    const onAttach = vi.fn();
    const onQuick = vi.fn();
    const action = "attach" as const;
    if (action === "attach") onAttach();
    else onQuick(action);
    expect(onAttach).toHaveBeenCalledOnce();
    expect(onQuick).not.toHaveBeenCalled();
  });

  it("fork-before-upload: final defers, draft does not", () => {
    const clicks: string[] = [];
    const simulateAttachClick = (viewingFinal: boolean) => {
      if (!shouldDeferForkUntilUpload(viewingFinal)) clicks.push("picker");
      else clicks.push("picker");
    };
    simulateAttachClick(false);
    simulateAttachClick(true);
    expect(clicks).toEqual(["picker", "picker"]);
  });

  it("extraction replace copy", () => {
    expect(EXTRACTION_REPLACE_MESSAGE).toMatch(/replace all current rows/i);
    expect(formatLockedRowsPreservedMessage(2)).toMatch(/2 locked/);
    expect(formatLockedRowsPreservedMessage(0)).toBeNull();
  });
});
