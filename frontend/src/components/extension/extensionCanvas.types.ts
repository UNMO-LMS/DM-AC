export type ExtensionCanvasMode = "hand" | "edit";

export type ExtensionFrameKind = "quotation" | "sales-order";

// "fit", one of the two records, or the key of a page card.
export type ExtensionView = "fit" | ExtensionFrameKind | (string & {});
