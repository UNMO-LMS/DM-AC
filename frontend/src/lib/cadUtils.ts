export const STEP_ACCEPT = ".step,.stp";
export const STEP_EXTENSIONS = ["step", "stp"] as const;
export const STEP_MAX_BYTES = 200 * 1024 * 1024;

export function isStepFile(file: File): boolean {
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  return STEP_EXTENSIONS.includes(ext as (typeof STEP_EXTENSIONS)[number]);
}

export function formatCadBytes(bytes?: number): string {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function validateStepFile(file: File): string | null {
  if (!isStepFile(file)) {
    return "Only STEP files (.step, .stp) are allowed.";
  }
  if (file.size > STEP_MAX_BYTES) {
    return "STEP file must be 200MB or smaller.";
  }
  return null;
}
