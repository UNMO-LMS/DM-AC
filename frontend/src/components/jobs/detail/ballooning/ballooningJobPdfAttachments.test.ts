import { describe, expect, it } from "vitest";
import type { UnifiedJobAttachment } from "../JobAttachmentsTab";
import { filterJobPdfAttachments } from "./ballooningJobPdfAttachments";

const att = (previewKind: UnifiedJobAttachment["previewKind"], key: string): UnifiedJobAttachment => ({
  key,
  source: previewKind === "step" ? "cad_model" : "item_file",
  label: key,
  previewKind,
  url: "/x",
  isPrimary: false,
});

describe("filterJobPdfAttachments", () => {
  it("keeps pdf only", () => {
    const list = [
      att("pdf", "a"),
      att("image", "b"),
      att("step", "c"),
      att("pdf", "d"),
    ];
    expect(filterJobPdfAttachments(list).map((a) => a.key)).toEqual(["a", "d"]);
  });
});
