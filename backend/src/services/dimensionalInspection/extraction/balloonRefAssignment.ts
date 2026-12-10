import type { DimensionalRowProposal } from "../dimensionalExtractionEngine";
import type { JobDimensionalPlanRow } from "../../../entity/JobDimensionalPlanRow";

export const BALLOON_REF_COLLISION_WARNING = "balloon_ref_collision";
export const BALLOON_REF_LOCKED_CLASH_WARNING = "balloon_ref_locked_clash";

import { isCircledDigitProposal } from "./proposalGeometry";

export { isCircledDigitProposal };

export function proposalsHaveVectorBalloonLinks(proposals: DimensionalRowProposal[]): boolean {
  return proposals.some((p) => p.extractionMetaJson?.balloonRef != null);
}

function metaNumber(meta: Record<string, unknown>, key: string): number | null {
  const v = meta[key];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function nextFreeRef(used: Set<number>, start = 1): number {
  let n = Math.max(1, start);
  while (used.has(n)) n++;
  return n;
}

function appendWarning(meta: Record<string, unknown>, code: string): void {
  const warnings = Array.isArray(meta.warnings) ? [...(meta.warnings as string[])] : [];
  if (!warnings.includes(code)) warnings.push(code);
  meta.warnings = warnings;
}

export type BalloonRefRowPlan = {
  proposalKey: string;
  ref: number;
  sortIndex: number;
  extractionMetaJson: Record<string, unknown>;
};

/**
 * Resolve row refs from balloon-linked proposals (pure — used by draft apply + tests).
 * When no balloonRef is present on any proposal, returns null (legacy contiguous numbering).
 */
export function planBalloonAwareRowRefs(
  proposals: DimensionalRowProposal[],
  lockedRows: JobDimensionalPlanRow[]
): BalloonRefRowPlan[] | null {
  if (!proposalsHaveVectorBalloonLinks(proposals)) return null;

  const lockedRefs = new Set(lockedRows.map((r) => r.ref).filter((n) => Number.isFinite(n)));
  const usedRefs = new Set<number>(lockedRefs);
  const working = proposals.map((p) => ({
    ...p,
    extractionMetaJson: { ...p.extractionMetaJson },
  }));

  const linked = working.filter((p) => metaNumber(p.extractionMetaJson, "balloonRef") != null);
  const unlinked = working.filter((p) => metaNumber(p.extractionMetaJson, "balloonRef") == null);

  const refByKey = new Map<string, number>();

  for (const proposal of linked.sort((a, b) => String(a.key).localeCompare(String(b.key)))) {
    const desired = metaNumber(proposal.extractionMetaJson, "balloonRef");
    if (desired == null) continue;
    let ref = desired;
    if (lockedRefs.has(ref) || usedRefs.has(ref)) {
      const prev = ref;
      ref = nextFreeRef(usedRefs, desired + 1);
      appendWarning(proposal.extractionMetaJson, lockedRefs.has(prev) ? BALLOON_REF_LOCKED_CLASH_WARNING : BALLOON_REF_COLLISION_WARNING);
    }
    usedRefs.add(ref);
    refByKey.set(proposal.key, ref);
  }

  const maxLinked = linked.length ? Math.max(...[...refByKey.values()]) : 0;

  const gapFill = (): number[] => {
    const gaps: number[] = [];
    for (let r = 1; r <= maxLinked; r++) if (!usedRefs.has(r)) gaps.push(r);
    return gaps;
  };

  let gaps = gapFill();
  for (const proposal of unlinked) {
    let ref: number;
    if (gaps.length) ref = gaps.shift()!;
    else {
      ref = nextFreeRef(usedRefs, maxLinked + 1);
    }
    usedRefs.add(ref);
    refByKey.set(proposal.key, ref);
  }

  const plans: BalloonRefRowPlan[] = working.map((p) => {
    const ref = refByKey.get(p.key);
    if (ref == null) throw new Error(`missing ref plan for proposal ${p.key}`);
    return {
      proposalKey: p.key,
      ref,
      sortIndex: 0,
      extractionMetaJson: p.extractionMetaJson,
    };
  });

  plans.sort((a, b) => a.ref - b.ref || a.proposalKey.localeCompare(b.proposalKey));
  plans.forEach((p, idx) => {
    p.sortIndex = idx;
  });

  return plans;
}

/** Contiguous 1..n numbering for proposals with no balloon links (existing behaviour). */
export function planLegacyContiguousRowRefs(
  proposals: DimensionalRowProposal[],
  lockedRows: JobDimensionalPlanRow[]
): BalloonRefRowPlan[] {
  const start = lockedRows.length;
  return proposals.map((p, idx) => ({
    proposalKey: p.key,
    ref: start + idx + 1,
    sortIndex: start + idx,
    extractionMetaJson: p.extractionMetaJson,
  }));
}
