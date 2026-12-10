/**
 * Unified Search Relevance Utility
 * 
 * Scores items against a query string so that:
 * 1. Exact matches appear first
 * 2. Prefix / "starts with" matches appear next
 * 3. Word-boundary matches (any word starts with query) appear next
 * 4. Substring / contains matches appear last
 */

export interface SearchFieldInput {
  text: string | null | undefined;
  weight?: number; // default 1.0
}

/**
 * Computes a numeric relevance score for a single candidate string against a normalized query.
 * Higher score = more relevant.
 */
export function calculateFieldScore(rawText: string | null | undefined, query: string, weight = 1.0): number {
  if (!rawText || !query) return 0;
  
  const text = String(rawText).trim().toLowerCase();
  const q = query.trim().toLowerCase();
  if (!text || !q) return 0;

  // 1. Exact match (highest priority)
  if (text === q) {
    return 10000 * weight;
  }

  // 2. Field starts with query
  if (text.startsWith(q)) {
    // Shorter text that starts with query is a closer match
    const lengthBonus = Math.max(0, 500 - Math.min(500, text.length));
    return (5000 + lengthBonus) * weight;
  }

  // 3. Any word in the field starts with query (e.g., "Mega Rin" or "Alpha-Rin")
  // Check word boundaries: spaces, dashes, underscores, slashes, periods
  const words = text.split(/[\s\-_\/.,;:()]+/);
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w.startsWith(q)) {
      const positionBonus = Math.max(0, 200 - i * 20);
      const wordLengthBonus = Math.max(0, 100 - Math.min(100, w.length));
      return (3000 + positionBonus + wordLengthBonus) * weight;
    }
  }

  // 4. Field contains query as a substring
  const index = text.indexOf(q);
  if (index !== -1) {
    const positionPenalty = Math.max(0, 300 - Math.min(300, index * 10));
    return (1000 + positionPenalty) * weight;
  }

  return 0;
}

/**
 * Computes the overall relevance score for an item across multiple fields.
 */
export function calculateItemRelevance(
  fields: Array<SearchFieldInput | string | null | undefined>,
  query: string
): number {
  if (!query) return 0;

  let maxScore = 0;
  for (const f of fields) {
    if (!f) continue;
    let text: string | null | undefined;
    let weight = 1.0;

    if (typeof f === "object" && "text" in f) {
      text = f.text;
      weight = f.weight ?? 1.0;
    } else {
      text = String(f);
    }

    const score = calculateFieldScore(text, query, weight);
    if (score > maxScore) {
      maxScore = score;
    }
  }

  return maxScore;
}

/**
 * Sorts an array of items by relevance to the query.
 * Ties are broken by the optional tieBreaker comparator, or fallback to original order.
 */
export function sortBySearchRelevance<T>(
  items: T[],
  query: string,
  fieldExtractor: (item: T) => Array<SearchFieldInput | string | null | undefined>,
  tieBreaker?: (a: T, b: T) => number
): T[] {
  const trimmed = query.trim();
  if (!trimmed || !Array.isArray(items) || items.length <= 1) {
    return items;
  }

  const scored = items.map((item, originalIndex) => ({
    item,
    originalIndex,
    score: calculateItemRelevance(fieldExtractor(item), trimmed),
  }));

  scored.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score; // higher score first
    }
    if (tieBreaker) {
      const tb = tieBreaker(a.item, b.item);
      if (tb !== 0) return tb;
    }
    return a.originalIndex - b.originalIndex;
  });

  return scored.map((s) => s.item);
}
