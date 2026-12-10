/**
 * Grade → density (g/cm³) lookup for Round Bar formula.
 * Config module — not hardcoded in UI components.
 * Unknown grades return null (user must enter density).
 */

export type MaterialDensitySeed = {
  /** Match tokens (case-insensitive) against the grade string */
  match: RegExp;
  densityGcm3: number;
  label: string;
};

/** Seed values — verify against supplier data sheets. */
export const MATERIAL_DENSITY_SEEDS: MaterialDensitySeed[] = [
  { label: "6082-T6 aluminium", match: /\b6082(?:-T6)?\b|aluminium|aluminum|\balu\b/i, densityGcm3: 2.7 },
  { label: "316L stainless", match: /\b316L?\b/i, densityGcm3: 8.0 },
  { label: "304 stainless", match: /\b304L?\b/i, densityGcm3: 7.93 },
  { label: "EN8 / mild / carbon steel", match: /\bEN8\b|mild\s*steel|carbon\s*steel|\bEN\d+\b/i, densityGcm3: 7.85 },
];

/**
 * Prefill density from grade. Returns null when unknown (empty field + block calc).
 */
export function lookupDensityByGrade(grade?: string | null): number | null {
  const g = String(grade || "").trim();
  if (!g) return null;
  for (const seed of MATERIAL_DENSITY_SEEDS) {
    if (seed.match.test(g)) return seed.densityGcm3;
  }
  return null;
}
