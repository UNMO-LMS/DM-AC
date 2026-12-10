import { describe, expect, it } from "vitest";
import { resolveNewDrawingAction } from "./ballooningNewDrawing";

describe("New drawing action", () => {
  it("opens attach when already on the only draft (no silent no-op)", () => {
    expect(
      resolveNewDrawingAction({
        extractionInProgress: false,
        draftId: 5,
        viewingVersionId: 5,
        viewingStatus: "draft",
      })
    ).toBe("attach_on_current_draft");
  });

  it("switches to draft then attach when viewing a final", () => {
    expect(
      resolveNewDrawingAction({
        extractionInProgress: false,
        draftId: 5,
        viewingVersionId: 9,
        viewingStatus: "final",
      })
    ).toBe("switch_draft_then_attach");
  });

  it("creates draft when none exists", () => {
    expect(
      resolveNewDrawingAction({
        extractionInProgress: false,
        draftId: null,
        viewingVersionId: 9,
        viewingStatus: "final",
      })
    ).toBe("create_draft_then_attach");
  });
});
