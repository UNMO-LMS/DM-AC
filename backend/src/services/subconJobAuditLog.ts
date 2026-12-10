const PREFIX = "[SubconJobAudit]";

function serializePayload(payload: Record<string, unknown>): string {
  try {
    return JSON.stringify(payload);
  } catch {
    return JSON.stringify({ event: payload.event, ts: payload.ts, error: "serialize_failed" });
  }
}

/** Single-line JSON audit log (grep-friendly). No PII. */
export function subconJobAudit(event: string, fields: Record<string, unknown> = {}): void {
  const payload = { event, ts: new Date().toISOString(), ...fields };
  console.log(`${PREFIX} ${serializePayload(payload)}`);
}

export function subconJobAuditJobCompleted(fields: {
  jobId?: number | null;
  priorStatus?: string | null;
  newStatus?: string;
  caller: string;
  reason: string;
  extra?: Record<string, unknown>;
}): void {
  const stack = new Error().stack;
  const stackShort = stack
    ? stack
        .split("\n")
        .slice(1, 14)
        .map((l) => l.trim())
        .join(" | ")
    : undefined;
  subconJobAudit("job_status_completed", {
    ...fields,
    stack: stackShort,
  });
}

export function isJobStatusCompleted(status: string | null | undefined): boolean {
  return String(status || "")
    .toLowerCase()
    .includes("complet");
}