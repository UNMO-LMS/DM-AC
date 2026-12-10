/** Policy for JobDimensionalTab `handleNewDrawing` (single draft per plan). */
export function resolveNewDrawingAction(input: {
  extractionInProgress: boolean;
  draftId: number | null;
  viewingVersionId: number | null;
  viewingStatus: "draft" | "final" | undefined;
}):
  | "noop_extracting"
  | "attach_on_current_draft"
  | "switch_draft_then_attach"
  | "create_draft_then_attach" {
  if (input.extractionInProgress) return "noop_extracting";
  const onDraftAlready =
    input.viewingStatus === "draft" &&
    input.draftId != null &&
    input.viewingVersionId === input.draftId;
  if (onDraftAlready) return "attach_on_current_draft";
  if (input.draftId != null && input.viewingVersionId !== input.draftId) {
    return "switch_draft_then_attach";
  }
  return "create_draft_then_attach";
}
