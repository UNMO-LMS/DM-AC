import { describe, expect, it } from "vitest";
import { isBallooningQuickActionDisabled } from "./ballooningQuickActions";

describe("isBallooningQuickActionDisabled", () => {
  it("allows new drawing while busy (matches toolbar)", () => {
    expect(
      isBallooningQuickActionDisabled("new_drawing", { busy: true, attachBusy: false, extractionInProgress: false })
    ).toBe(false);
  });

  it("blocks new drawing during extraction or attach", () => {
    expect(
      isBallooningQuickActionDisabled("new_drawing", { busy: false, attachBusy: true })
    ).toBe(true);
    expect(
      isBallooningQuickActionDisabled("new_drawing", { extractionInProgress: true })
    ).toBe(true);
  });

  it("blocks other actions when busy", () => {
    expect(isBallooningQuickActionDisabled("attach", { busy: true })).toBe(true);
  });
});
