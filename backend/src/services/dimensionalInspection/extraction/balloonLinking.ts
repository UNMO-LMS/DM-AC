import type { PdfCircleLikePath, PdfLineSegment } from "../../../shared/pdf/extractPageGraphics";
import type { DimensionalRowProposal } from "../dimensionalExtractionEngine";
import type { VectorBalloonDetection } from "./balloonVectorDetection";
import {
  distancePointToBbox,
  lineSegmentEndpoints,
  pointNearBbox,
  proposalBalloonTargetBbox,
  touchesCircleEdge,
} from "./proposalGeometry";
import { isCircledDigitProposal } from "./proposalGeometry";
import { minCostBalloonAssignment, pairingCostLeaderThenNearest } from "./balloonAssignment";

export const BALLOON_AMBIGUOUS_LINK_WARNING = "ambiguous_link";

export type BalloonLinkMethod = "leader" | "nearest";

export type BalloonLinkCandidate = {
  proposal: DimensionalRowProposal;
  method: BalloonLinkMethod;
  score: number;
  baselineDelta: number;
  dxDelta: number;
};

const SCORE_TIE_EPS = 0.05;
const LEADER_CIRCLE_TOL = 2.5;
const LEADER_BBOX_PAD = 8;

function isLinkableProposal(proposal: DimensionalRowProposal): boolean {
  if (isCircledDigitProposal(proposal)) return false;
  if (proposal.minValue == null && proposal.maxValue == null) return false;
  return proposalBalloonTargetBbox(proposal) != null;
}

/** Distance to bbox, with a soft baseline penalty so collinear callouts win over unrelated nearby dims. */
function nearestRankScore(c: BalloonLinkCandidate): number {
  const baselinePenalty = Math.max(0, c.baselineDelta - 12) * 1.75;
  return c.score + baselinePenalty;
}

function compareNearestRank(a: BalloonLinkCandidate, b: BalloonLinkCandidate): number {
  return (
    nearestRankScore(a) - nearestRankScore(b) ||
    a.baselineDelta - b.baselineDelta ||
    a.dxDelta - b.dxDelta ||
    a.proposal.key.localeCompare(b.proposal.key)
  );
}

function compareLeaderRank(a: BalloonLinkCandidate, b: BalloonLinkCandidate): number {
  return a.score - b.score || compareNearestRank(a, b);
}

function candidatesTie(a: BalloonLinkCandidate, b: BalloonLinkCandidate, nearest: boolean): boolean {
  if (nearest) {
    return (
      Math.abs(nearestRankScore(a) - nearestRankScore(b)) <= SCORE_TIE_EPS &&
      Math.abs(a.baselineDelta - b.baselineDelta) <= SCORE_TIE_EPS &&
      Math.abs(a.dxDelta - b.dxDelta) <= SCORE_TIE_EPS
    );
  }
  return Math.abs(a.score - b.score) <= SCORE_TIE_EPS && compareNearestRank(a, b) === 0;
}

export function leaderCandidates(
  balloon: VectorBalloonDetection,
  lineSegments: PdfLineSegment[],
  proposals: DimensionalRowProposal[]
): BalloonLinkCandidate[] {
  const circle = balloon.circle;
  const out: BalloonLinkCandidate[] = [];

  for (const line of lineSegments) {
    const [a, b] = lineSegmentEndpoints(line);
    const aOn = touchesCircleEdge(a, circle.centerX, circle.centerY, circle.radius, LEADER_CIRCLE_TOL);
    const bOn = touchesCircleEdge(b, circle.centerX, circle.centerY, circle.radius, LEADER_CIRCLE_TOL);
    if (aOn === bOn) continue;
    const tip = aOn ? b : a;

    for (const proposal of proposals) {
      const bbox = proposalBalloonTargetBbox(proposal);
      if (!bbox || !pointNearBbox(tip, bbox, LEADER_BBOX_PAD)) continue;
      const score = distancePointToBbox(tip, bbox);
      const baselineDelta = Math.abs(balloon.circle.centerY - (bbox.y + bbox.height / 2));
      const dxDelta = Math.abs(balloon.circle.centerX - (bbox.x + bbox.width / 2));
      out.push({ proposal, method: "leader", score, baselineDelta, dxDelta });
    }
  }

  out.sort(compareLeaderRank);
  return out;
}

export function nearestCandidates(balloon: VectorBalloonDetection, proposals: DimensionalRowProposal[]): BalloonLinkCandidate[] {
  const center = { x: balloon.circle.centerX, y: balloon.circle.centerY };
  const out: BalloonLinkCandidate[] = [];

  for (const proposal of proposals) {
    const bbox = proposalBalloonTargetBbox(proposal);
    if (!bbox) continue;
    const score = distancePointToBbox(center, bbox);
    const baselineDelta = Math.abs(center.y - (bbox.y + bbox.height / 2));
    const dxDelta = Math.abs(center.x - (bbox.x + bbox.width / 2));
    out.push({ proposal, method: "nearest", score, baselineDelta, dxDelta });
  }

  out.sort(compareNearestRank);
  return out;
}

export type BalloonLinkPageStats = {
  leader: number;
  nearest: number;
  unlinked: number;
  ambiguous: number;
};

export type BalloonLinkingResult = {
  proposals: DimensionalRowProposal[];
  stats: BalloonLinkPageStats;
  unlinkedBalloons: VectorBalloonDetection[];
};

function appendWarning(meta: Record<string, unknown>, code: string): void {
  const warnings = Array.isArray(meta.warnings) ? [...(meta.warnings as string[])] : [];
  if (!warnings.includes(code)) warnings.push(code);
  meta.warnings = warnings;
}

/** True tied top-two under leader-first then nearest rules (same as pre-Hungarian greedy). */
function ambiguousTiedProposals(
  balloon: VectorBalloonDetection,
  linkable: DimensionalRowProposal[],
  lineSegments: PdfLineSegment[]
): DimensionalRowProposal[] | null {
  const leaders = leaderCandidates(balloon, lineSegments, linkable);
  if (leaders.length >= 2 && candidatesTie(leaders[0], leaders[1], false)) {
    return [leaders[0].proposal, leaders[1].proposal];
  }
  if (leaders.length > 0) return null;

  const nearest = nearestCandidates(balloon, linkable);
  if (nearest.length >= 2 && candidatesTie(nearest[0], nearest[1], true)) {
    return [nearest[0].proposal, nearest[1].proposal];
  }
  return null;
}

function flagAmbiguousBalloonOnProposals(
  proposals: DimensionalRowProposal[],
  balloon: VectorBalloonDetection,
  tied: DimensionalRowProposal[]
): void {
  for (const tiedProp of tied) {
    const idx = proposals.findIndex((p) => p.key === tiedProp.key);
    if (idx < 0) continue;
    const meta = { ...proposals[idx].extractionMetaJson };
    appendWarning(meta, BALLOON_AMBIGUOUS_LINK_WARNING);
    meta.ambiguousBalloonRef = balloon.number;
    proposals[idx] = { ...proposals[idx], extractionMetaJson: meta };
  }
}

/**
 * PR-6d — link vector balloons to dimension proposals (leader first, then nearest).
 * PR-6c proximity fallback is intentionally deferred — not implemented.
 */
export function linkBalloonsToProposals(input: {
  proposals: DimensionalRowProposal[];
  balloons: VectorBalloonDetection[];
  lineSegments: PdfLineSegment[];
}): BalloonLinkingResult {
  const proposals = input.proposals.map((p) => ({
    ...p,
    extractionMetaJson: { ...p.extractionMetaJson },
  }));
  const linkable = proposals.filter(isLinkableProposal);
  const stats: BalloonLinkPageStats = { leader: 0, nearest: 0, unlinked: 0, ambiguous: 0 };
  const unlinkedBalloons: VectorBalloonDetection[] = [];

  const sortedBalloons = [...input.balloons].sort((a, b) => a.number - b.number);
  const eligibleBalloons: VectorBalloonDetection[] = [];

  for (const balloon of sortedBalloons) {
    const tied = ambiguousTiedProposals(balloon, linkable, input.lineSegments);
    if (tied) {
      stats.unlinked += 1;
      stats.ambiguous += 1;
      unlinkedBalloons.push(balloon);
      flagAmbiguousBalloonOnProposals(proposals, balloon, tied);
      continue;
    }
    eligibleBalloons.push(balloon);
  }

  const assignment = minCostBalloonAssignment(eligibleBalloons, linkable, (balloon, proposal) =>
    pairingCostLeaderThenNearest(balloon, proposal, input.lineSegments, leaderCandidates)
  );

  const assignedBalloons = new Set<VectorBalloonDetection>();
  for (const pair of assignment) {
    assignedBalloons.add(pair.balloon);
    if (pair.method === "leader") stats.leader += 1;
    else stats.nearest += 1;

    const idx = proposals.findIndex((p) => p.key === pair.proposal.key);
    const target = idx >= 0 ? proposals[idx] : pair.proposal;
    const meta = { ...target.extractionMetaJson };
    meta.balloonRef = pair.balloon.number;
    meta.balloonSource = "vector";
    meta.balloonBbox = pair.balloon.circle.bbox;
    meta.linkMethod = pair.method;
    meta.balloonCircle = {
      centerX: pair.balloon.circle.centerX,
      centerY: pair.balloon.circle.centerY,
      radius: pair.balloon.circle.radius,
      drawStyle: pair.balloon.circle.drawStyle,
    } satisfies Partial<PdfCircleLikePath>;
    proposals[idx] = { ...target, extractionMetaJson: meta };
  }

  for (const balloon of eligibleBalloons) {
    if (!assignedBalloons.has(balloon)) {
      stats.unlinked += 1;
      unlinkedBalloons.push(balloon);
    }
  }

  return { proposals, stats, unlinkedBalloons };
}
