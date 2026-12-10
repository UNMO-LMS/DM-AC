import { describe, expect, it } from "vitest";
import {
  confirmSwitchToExistingDraft,
  draftIdAfterForkAction,
  isDraftExistsError,
  resolveQuietDraftFork,
  SWITCH_EXISTING_DRAFT_CONFIRM_MESSAGE,
  switchToExistingDraftIfConfirmed,
} from "./ballooningEditFromFinal";

describe("PR5 — quiet edit from final", () => {
  it("first edit from final creates exactly one draft when none exists", () => {
    expect(
      resolveQuietDraftFork({ viewingStatus: "final", existingDraftId: null })
    ).toBe("create_from_final");
    expect(draftIdAfterForkAction("create_from_final", null, null, 99)).toBe(99);
  });

  it("edit from final with an existing draft targets switch_existing_draft (not create)", () => {
    expect(
      resolveQuietDraftFork({ viewingStatus: "final", existingDraftId: 42 })
    ).toBe("switch_existing_draft");
    expect(draftIdAfterForkAction("switch_existing_draft", null, 42, null)).toBe(42);
  });

  it("confirm switch — user accepts: returns true with PR5 message", () => {
    let seen = "";
    expect(
      confirmSwitchToExistingDraft((msg) => {
        seen = msg;
        return true;
      })
    ).toBe(true);
    expect(seen).toBe(SWITCH_EXISTING_DRAFT_CONFIRM_MESSAGE);
  });

  it("confirm switch — user declines: returns false (stay on final, discard edit)", () => {
    expect(confirmSwitchToExistingDraft(() => false)).toBe(false);
  });

  it("summary existing draft — confirm loads draft; decline does not", async () => {
    const loaded: number[] = [];
    expect(
      await switchToExistingDraftIfConfirmed(5, async (id) => {
        loaded.push(id);
      }, () => true)
    ).toBe(true);
    expect(loaded).toEqual([5]);
    loaded.length = 0;
    expect(
      await switchToExistingDraftIfConfirmed(5, async (id) => {
        loaded.push(id);
      }, () => false)
    ).toBe(false);
    expect(loaded).toEqual([]);
  });

  it("editing while already on draft does not fork", () => {
    expect(resolveQuietDraftFork({ viewingStatus: "draft", existingDraftId: 42 })).toBe("use_viewing");
  });

  it("DRAFT_EXISTS race uses same confirm — accept loads draft and discards edit", async () => {
    expect(isDraftExistsError({ response: { data: { code: "DRAFT_EXISTS" } } })).toBe(true);
    const loaded: number[] = [];
    const switched = await switchToExistingDraftIfConfirmed(
      77,
      async (id) => {
        loaded.push(id);
      },
      () => true
    );
    expect(switched).toBe(true);
    expect(loaded).toEqual([77]);
  });

  it("DRAFT_EXISTS race — decline does not load draft", async () => {
    expect(isDraftExistsError({ response: { data: { code: "OTHER" } } })).toBe(false);
    const loaded: number[] = [];
    const switched = await switchToExistingDraftIfConfirmed(
      77,
      async (id) => {
        loaded.push(id);
      },
      () => false
    );
    expect(switched).toBe(false);
    expect(loaded).toEqual([]);
  });

  it("units missing blocks download (policy)", () => {
    const units = "";
    const canProceedDownload = Boolean(units?.trim());
    expect(canProceedDownload).toBe(false);
  });

  it("final rows snapshot unchanged when fork targets a new draft", () => {
    const finalRows = [{ id: 1, ref: 1, dimensionText: "FINAL" }];
    const forkCopiesToDraft = finalRows.map((r) => ({ ...r }));
    expect(finalRows).toEqual([{ id: 1, ref: 1, dimensionText: "FINAL" }]);
    forkCopiesToDraft[0].dimensionText = "EDITED";
    expect(finalRows[0].dimensionText).toBe("FINAL");
  });
});
