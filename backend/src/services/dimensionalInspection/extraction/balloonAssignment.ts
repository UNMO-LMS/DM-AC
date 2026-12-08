import type { PdfLineSegment } from "../../../shared/pdf/extractPageGraphics";
import type { DimensionalRowProposal } from "../dimensionalExtractionEngine";
import type { VectorBalloonDetection } from "./balloonVectorDetection";
import type { BalloonLinkCandidate, BalloonLinkMethod } from "./balloonLinking";
import { distancePointToBbox, proposalBalloonTargetBbox } from "./proposalGeometry";

export const INFEASIBLE_PAIRING_COST = 1e8;
const DUMMY_PAD_COST = 0;

export type BalloonAssignmentPair = {
  balloon: VectorBalloonDetection;
  proposal: DimensionalRowProposal;
  method: BalloonLinkMethod;
  cost: number;
};

/**
 * Hungarian algorithm (min-cost perfect matching on a square cost matrix), O(n³).
 * Returns `assignment[row] = column` for n rows.
 */
export function hungarianMinAssignment(cost: number[][]): number[] {
  const n = cost.length;
  if (!n) return [];
  const u = new Float64Array(n + 1);
  const v = new Float64Array(n + 1);
  const p = new Int32Array(n + 1);
  const way = new Int32Array(n + 1);
  const assignment = new Int32Array(n).fill(-1);

  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Float64Array(n + 1);
    minv.fill(Number.POSITIVE_INFINITY);
    const used = new Uint8Array(n + 1);
    do {
      used[j0] = 1;
      const i0 = p[j0];
      let delta = Number.POSITIVE_INFINITY;
      let j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (used[j]) continue;
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  for (let j = 1; j <= n; j++) {
    const row = p[j] - 1;
    if (row >= 0) assignment[row] = j - 1;
  }
  return [...assignment];
}

function buildPaddedCostMatrix(
  balloons: VectorBalloonDetection[],
  proposals: DimensionalRowProposal[],
  pairingCost: (balloon: VectorBalloonDetection, proposal: DimensionalRowProposal) => {
    cost: number;
    method: BalloonLinkMethod;
  }
): { matrix: number[][]; size: number; nBalloons: number; nProposals: number } {
  const nBalloons = balloons.length;
  const nProposals = proposals.length;
  const size = Math.max(nBalloons, nProposals, 1);
  const matrix: number[][] = [];

  for (let i = 0; i < size; i++) {
    const row: number[] = [];
    for (let j = 0; j < size; j++) {
      const realBalloon = i < nBalloons;
      const realProposal = j < nProposals;
      if (!realBalloon && !realProposal) {
        row.push(DUMMY_PAD_COST);
      } else if (!realBalloon && realProposal) {
        row.push(INFEASIBLE_PAIRING_COST);
      } else if (realBalloon && !realProposal) {
        row.push(DUMMY_PAD_COST);
      } else {
        const c = pairingCost(balloons[i], proposals[j]);
        row.push(c.cost >= INFEASIBLE_PAIRING_COST ? INFEASIBLE_PAIRING_COST : c.cost);
      }
    }
    matrix.push(row);
  }

  return { matrix, size, nBalloons, nProposals };
}

/**
 * Min-cost one-to-one matching (polynomial). Supports unequal balloon vs proposal counts.
 */
export function minCostBalloonAssignment(
  balloons: VectorBalloonDetection[],
  proposals: DimensionalRowProposal[],
  pairingCost: (balloon: VectorBalloonDetection, proposal: DimensionalRowProposal) => {
    cost: number;
    method: BalloonLinkMethod;
  }
): BalloonAssignmentPair[] {
  if (!balloons.length || !proposals.length) return [];

  const { matrix, size, nBalloons, nProposals } = buildPaddedCostMatrix(balloons, proposals, pairingCost);
  const colForRow = hungarianMinAssignment(matrix);

  const pairs: BalloonAssignmentPair[] = [];
  for (let i = 0; i < nBalloons; i++) {
    const j = colForRow[i];
    if (j == null || j < 0 || j >= nProposals) continue;
    const scored = pairingCost(balloons[i], proposals[j]);
    if (scored.cost >= INFEASIBLE_PAIRING_COST) continue;
    pairs.push({
      balloon: balloons[i],
      proposal: proposals[j],
      method: scored.method,
      cost: scored.cost,
    });
  }
  return pairs;
}

export function pairingCostLeaderThenNearest(
  balloon: VectorBalloonDetection,
  proposal: DimensionalRowProposal,
  lineSegments: PdfLineSegment[],
  leaderCandidate: (balloon: VectorBalloonDetection, lines: PdfLineSegment[], proposals: DimensionalRowProposal[]) => BalloonLinkCandidate[]
): { cost: number; method: BalloonLinkMethod } {
  const leaders = leaderCandidate(balloon, lineSegments, [proposal]);
  if (leaders.length) {
    return { cost: leaders[0].score, method: "leader" };
  }
  const bbox = proposalBalloonTargetBbox(proposal);
  if (!bbox) return { cost: INFEASIBLE_PAIRING_COST, method: "nearest" };
  const center = { x: balloon.circle.centerX, y: balloon.circle.centerY };
  return { cost: distancePointToBbox(center, bbox), method: "nearest" };
}
