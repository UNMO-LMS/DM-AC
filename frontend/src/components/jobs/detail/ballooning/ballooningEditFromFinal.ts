import type { DimensionalPlanSummaryResponse } from "../../../../api/jobDimensionalInspectionApi";

export type QuietDraftForkAction = "use_viewing" | "switch_existing_draft" | "create_from_final";

export function resolveQuietDraftFork(input: {
  viewingStatus: "draft" | "final" | undefined;
  existingDraftId: number | null | undefined;
}): QuietDraftForkAction {
  if (input.viewingStatus === "draft") return "use_viewing";
  if (input.existingDraftId != null) return "switch_existing_draft";
  return "create_from_final";
}

export function draftIdAfterForkAction(
  action: QuietDraftForkAction,
  viewingDraftId: number | null,
  existingDraftId: number | null,
  createdDraftId: number | null
): number | null {
  if (action === "use_viewing") return viewingDraftId;
  if (action === "switch_existing_draft") return existingDraftId;
  return createdDraftId;
}

export function isDraftExistsError(err: unknown): boolean {
  const e = err as { response?: { data?: { code?: string } } };
  return e?.response?.data?.code === "DRAFT_EXISTS";
}

export function existingDraftIdFromSummary(summary: DimensionalPlanSummaryResponse | null): number | null {
  return summary?.draft?.id ?? null;
}

export const SWITCH_EXISTING_DRAFT_CONFIRM_MESSAGE =
  "A draft already exists. Switch to it? Your edit will not be applied.";

/** Returns true when the user confirms switching away from a final to the existing draft. */
export function confirmSwitchToExistingDraft(
  confirmFn: (message: string) => boolean = (message) =>
    typeof window !== "undefined" && window.confirm(message)
): boolean {
  return confirmFn(SWITCH_EXISTING_DRAFT_CONFIRM_MESSAGE);
}

/**
 * PR5: switch to an existing draft after confirm (summary or DRAFT_EXISTS race).
 * Returns true when the draft was loaded; false when the user declined or load failed.
 */
export async function switchToExistingDraftIfConfirmed(
  draftId: number,
  loadDraft: (id: number) => Promise<unknown>,
  confirmFn: () => boolean = () => confirmSwitchToExistingDraft()
): Promise<boolean> {
  if (!confirmFn()) return false;
  await loadDraft(draftId);
  return true;
}
