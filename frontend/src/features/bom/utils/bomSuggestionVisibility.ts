/** Whole-BOM and per-line suggestion UI only on the root item's flat BOM tab. */
export function shouldShowRootBomSuggestion(opts: {
  rawMaterialPickerV2: boolean;
  isExplodedView: boolean;
  isNestedBomRow?: boolean;
}): boolean {
  return Boolean(
    opts.rawMaterialPickerV2 && !opts.isExplodedView && !opts.isNestedBomRow
  );
}

export function shouldShowPerLineBomSuggestion(opts: {
  isExplodedView: boolean;
  isNestedBomRow?: boolean;
  isFormulaFormRow: boolean;
}): boolean {
  return Boolean(
    !opts.isExplodedView && !opts.isNestedBomRow && opts.isFormulaFormRow
  );
}
