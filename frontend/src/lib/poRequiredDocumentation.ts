export const PO_REQUIRED_DOC_OPTIONS = [
  { key: "certificate_of_conformity", label: "CERTIFICATE OF CONFORMITY" },
  { key: "mill_test_certificate", label: "BS EN 10204 3.1 MILL TEST CERTIFICATE" },
  { key: "non_destructive_exam", label: "NON-DESTRUCTIVE EXAM. RESULTS" },
  { key: "mechanical_test_results", label: "OTHER MECHANICAL TEST RESULTS" },
  { key: "dimensional_inspection", label: "DIMENSIONAL INSPECTION REPORT" },
  { key: "supplied_qty_100", label: "100% SUPPLIED QTY" },
  { key: "batch_sample_10pcs", label: "BATCH SAMPLE QTY 10 Pcs" },
] as const;

export function parseRequiredDocumentation(raw?: string | string[] | null): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map(String);
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}
