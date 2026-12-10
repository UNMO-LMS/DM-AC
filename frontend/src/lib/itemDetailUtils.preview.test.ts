import { describe, expect, it } from "vitest";
import {
  getCatalogItemPreview,
  resolveItemSummaryCoverPath,
  resolveItemSummaryPreview,
} from "./itemDetailUtils";

describe("itemDetailUtils preview and cover resolution", () => {
  it("resolves cover path with resolveItemSummaryCoverPath (images only)", () => {
    expect(
      resolveItemSummaryCoverPath({
        itemImage: "/uploads/items/drawing.pdf",
        item: { attachments: ["/uploads/items/photo.png"] },
      })
    ).toBe("/uploads/items/photo.png");

    expect(
      resolveItemSummaryCoverPath({
        itemImage: "/uploads/items/drawing.pdf",
        item: { attachments: [] },
      })
    ).toBeNull();
  });

  it("resolves preview with resolveItemSummaryPreview", () => {
    const preview = resolveItemSummaryPreview({
      itemImage: "/uploads/items/drawing.pdf",
    });
    expect(preview).toEqual({
      path: "/uploads/items/drawing.pdf",
      name: "drawing.pdf",
      variant: "pdf",
    });
  });

  it("resolves raster image from itemImage as cover", () => {
    const item = {
      itemImage: "/uploads/items/gear.png",
      attachments: [],
    };
    const preview = getCatalogItemPreview(item);
    expect(preview).toEqual({
      path: "/uploads/items/gear.png",
      name: "gear.png",
      variant: "image",
    });
  });

  it("resolves PDF from itemImage as cover", () => {
    const item = {
      itemImage: "/uploads/items/blueprint.pdf",
      attachments: [],
    };
    const preview = getCatalogItemPreview(item);
    expect(preview).toEqual({
      path: "/uploads/items/blueprint.pdf",
      name: "blueprint.pdf",
      variant: "pdf",
    });
  });

  it("resolves image from attachments when itemImage is null", () => {
    const item = {
      itemImage: null,
      attachments: ["/uploads/items/attachment-photo.jpg"],
    };
    const preview = getCatalogItemPreview(item);
    expect(preview).toEqual({
      path: "/uploads/items/attachment-photo.jpg",
      variant: "image",
    });
  });

  it("resolves PDF from attachments when itemImage is null", () => {
    const item = {
      itemImage: null,
      attachments: ["/uploads/items/drawing.pdf"],
    };
    const preview = getCatalogItemPreview(item);
    expect(preview).toEqual({
      path: "/uploads/items/drawing.pdf",
      name: "drawing.pdf",
      variant: "pdf",
    });
  });

  it("resolves PDF from JSON string attachments", () => {
    const item = {
      itemImage: null,
      attachments: JSON.stringify(["/uploads/items/schematic.pdf"]),
    };
    const preview = getCatalogItemPreview(item);
    expect(preview).toEqual({
      path: "/uploads/items/schematic.pdf",
      name: "schematic.pdf",
      variant: "pdf",
    });
  });

  it("prefers image over PDF attachment when itemImage is not set", () => {
    const item = {
      itemImage: null,
      attachments: ["/uploads/items/drawing.pdf", "/uploads/items/photo.png"],
    };
    const preview = getCatalogItemPreview(item);
    expect(preview).toEqual({
      path: "/uploads/items/photo.png",
      variant: "image",
    });
  });

  it("honors explicit PDF itemImage even when attachments include images", () => {
    const item = {
      itemImage: "/uploads/items/drawing.pdf",
      attachments: ["/uploads/items/photo.png"],
    };
    const preview = getCatalogItemPreview(item);
    expect(preview).toEqual({
      path: "/uploads/items/drawing.pdf",
      name: "drawing.pdf",
      variant: "pdf",
    });
  });

  it("returns null when item has no image and no attachments", () => {
    const item = {
      itemImage: null,
      attachments: [],
    };
    const preview = getCatalogItemPreview(item);
    expect(preview).toBeNull();
  });
});
