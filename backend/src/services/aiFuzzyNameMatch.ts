/**
 * Fuzzy name matching for AI customer/vendor lookups (fuzzball / Levenshtein).
 * One lookup path for exact + typo queries — not per-misspelling regexes.
 */
import fuzzball from "fuzzball";

export function normalizeNameForMatch(value: string): string {
  return String(value || "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Similarity in [0, 1] using fuzzball scorers. */
export function nameSimilarity(a: string, b: string): number {
  const na = normalizeNameForMatch(a);
  const nb = normalizeNameForMatch(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;

  const scores = [
    fuzzball.ratio(na, nb),
    fuzzball.token_set_ratio(na, nb),
    fuzzball.partial_ratio(na, nb),
  ];

  // First/last-name typos: "Micheal" vs "Michael Brown"
  for (const token of nb.split(" ").filter((t) => t.length >= 4)) {
    scores.push(fuzzball.ratio(na, token));
    scores.push(fuzzball.partial_ratio(na, token));
  }
  for (const token of na.split(" ").filter((t) => t.length >= 4)) {
    scores.push(fuzzball.ratio(token, nb));
  }

  return Math.max(...scores) / 100;
}

export interface FuzzyNameMatch<T> {
  item: T;
  score: number;
  matchedName: string;
}

export function findBestFuzzyNameMatch<T>(
  query: string,
  candidates: T[],
  getNames: (item: T) => Array<string | null | undefined>,
  minScore = 0.72
): FuzzyNameMatch<T> | null {
  const all = findTopFuzzyNameMatches(query, candidates, getNames, minScore, 0);
  return all[0] ?? null;
}

/**
 * All fuzzy hits within `tieWindow` of the best score (default 0.03).
 * Used for duplicate-name disambiguation — never silently pick among ties.
 */
export function findTopFuzzyNameMatches<T>(
  query: string,
  candidates: T[],
  getNames: (item: T) => Array<string | null | undefined>,
  minScore = 0.72,
  tieWindow = 0.03
): FuzzyNameMatch<T>[] {
  const q = normalizeNameForMatch(query);
  if (!q || q.length < 2 || !candidates.length) return [];

  const scored: FuzzyNameMatch<T>[] = [];
  const seen = new Set<T>();

  for (const item of candidates) {
    let bestForItem: FuzzyNameMatch<T> | null = null;
    for (const raw of getNames(item)) {
      if (!raw) continue;
      const score = nameSimilarity(q, raw);
      if (score < minScore) continue;
      if (!bestForItem || score > bestForItem.score) {
        bestForItem = { item, score, matchedName: raw };
      }
    }
    if (bestForItem && !seen.has(item)) {
      seen.add(item);
      scored.push(bestForItem);
    }
  }

  if (!scored.length) return [];
  scored.sort((a, b) => b.score - a.score);
  const best = scored[0].score;
  return scored.filter((m) => best - m.score <= tieWindow);
}

/** Explicit data-command verbs / structures (list, lookup, count, export). */
const COMMAND_VERB =
  /\b(show|list|get|view|give|display|share|pull\s*up|download|csv|export|how\s+many|number\s+of|count|find|search|look\s*up|named|called|with\s+name|by\s+name|named\s+as|email|phone|address|details?|record|who\s+are|what\s+are)\b/i;

/**
 * True when the user is talking *about* customers/vendors conversationally,
 * not issuing a data command. Prefer this over dumping a full list.
 */
export function isConversationalEntityTopic(message: string): boolean {
  const raw = String(message || "").trim();
  const m = raw.toLowerCase();
  if (!/\b(customers?|vendors?|suppliers?|compan(?:y|ies))\b/.test(m)) return false;

  // Specific conversational framing phrases (takes priority over generic command verbs)
  if (
    /\bcan\s+you\s+help\s+me\s+find\s+a\s+customer\b/i.test(m) ||
    /\bi\s+want\s+to\s+check\s+a\s+customer\s+record\b/i.test(m) ||
    /\bi\s+need\s+information\s+about\s+one\s+of\s+our\s+customers\b/i.test(m) ||
    /\bi\s+need\s+some\s+information\s+about\s+customers\b/i.test(m) ||
    /\bi\s+want\s+to\s+know\s+about\s+our\s+customers\b/i.test(m)
  ) {
    return true;
  }

  // Any clear command verb → not conversational
  if (COMMAND_VERB.test(m)) return false;

  // Existence / yes-no with a name still counts as a command
  if (/\b(do we have|is there|have we got)\b/.test(m) && /\b(customer|vendor|supplier)\b/.test(m)) {
    return false;
  }
  if (/\bis\s+.+\s+a\s+customer\b/.test(m) || /\bdoes\s+.+\s+exist\b/.test(m)) {
    return false;
  }

  // Discussion / soft framing
  if (
    /\b(discuss|discussion|talk\s+about|talk\s+with|speaking\s+about|regarding|question\s+about)\b/.test(m) ||
    /\bi\s+want\s+to\s+discuss\b/.test(m) ||
    /\bsorry\b/.test(m) ||
    /\bcan\s+we\s+talk\b/.test(m) ||
    /\bi\s+have\s+a\s+question\b/.test(m) ||
    /\b(help\s+me|can you help)\b/.test(m)
  ) {
    return true;
  }

  // Bare topic mention without a command verb ("about customers", "regarding customers")
  if (
    /\b(about|regarding|concerning|re:)\s+(our\s+)?(customers?|vendors?|suppliers?)\b/.test(m) &&
    !COMMAND_VERB.test(m)
  ) {
    return true;
  }

  return false;
}

/**
 * True only when the message has a real list/lookup command shape
 * (not a conversational mention of the entity).
 */
export function hasEntityCommandVerb(message: string): boolean {
  return COMMAND_VERB.test(String(message || ""));
}
