export type GeneralToleranceRules = {
  x_xx?: string;
  x_xxx?: string;
  angular?: string;
  rawSnippets?: string[];
};

export type GeneralToleranceRuleOption = {
  id: "x_xx" | "x_xxx" | "angular";
  label: string;
  value: string;
};

export function listGeneralToleranceRuleOptions(rules: GeneralToleranceRules | null | undefined): GeneralToleranceRuleOption[] {
  if (!rules) return [];
  const out: GeneralToleranceRuleOption[] = [];
  if (rules.x_xx) {
    out.push({ id: "x_xx", label: "X.XX (2 places)", value: rules.x_xx });
  }
  if (rules.x_xxx) {
    out.push({ id: "x_xxx", label: "X.XXX (3 places)", value: rules.x_xxx });
  }
  if (rules.angular) {
    out.push({ id: "angular", label: "Angles", value: rules.angular });
  }
  return out;
}

/** Parses "+/- 0.005", "±0.01", etc. */
export function parseToleranceMagnitude(ruleText: string): number | null {
  const m = (ruleText || "").match(/(\d+(?:\.\d+)?)/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

/** Nominal linear value from dimension text (strips Ø and picks first decimal). */
export function parseNominalLinearInches(dimensionText: string): number | null {
  const cleaned = (dimensionText || "").replace(/[Ø⌀]/g, " ").trim();
  const m = cleaned.match(/(\d+\.\d+)/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

function formatToleranceValue(n: number): string {
  const s = n.toFixed(6).replace(/\.?0+$/, "");
  return s;
}

export function applyGeneralToleranceRuleToLinearRow(
  dimensionText: string,
  rule: GeneralToleranceRuleOption
): { minValue: string; maxValue: string } | { error: string } {
  if (rule.id === "angular") {
    return { error: "Angular general tolerance is not applied to linear dimensions from this action." };
  }
  const tol = parseToleranceMagnitude(rule.value);
  if (tol == null) {
    return { error: "Could not parse tolerance from title block." };
  }
  const nominal = parseNominalLinearInches(dimensionText);
  if (nominal == null) {
    return { error: "Enter a linear dimension with a decimal nominal (e.g. 2.280 or Ø1.250)." };
  }
  const min = nominal - tol;
  const max = nominal + tol;
  return { minValue: formatToleranceValue(min), maxValue: formatToleranceValue(max) };
}

export function parseExtractedHeader(
  headerSnapshotJson: Record<string, unknown> | null | undefined
): {
  generalTolerances: GeneralToleranceRules | null;
  unitsFromHeader: "IN" | "MM" | null;
} {
  const extracted = headerSnapshotJson?.extractedHeader;
  if (!extracted || typeof extracted !== "object") {
    return { generalTolerances: null, unitsFromHeader: null };
  }
  const eh = extracted as Record<string, unknown>;
  const gt = eh.generalTolerances;
  const generalTolerances =
    gt && typeof gt === "object" ? (gt as GeneralToleranceRules) : null;
  return { generalTolerances, unitsFromHeader: null };
}
