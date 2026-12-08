/** ISO date YYYY-MM-DD in server local time. */
export function todayIsoDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function taskScheduleMeta(): Record<string, unknown> {
  const today = todayIsoDate();
  return {
    assignedDate: today,
    dueDate: today,
    isLate: false,
  };
}

export function isTaskLate(meta: Record<string, unknown> | null | undefined): boolean {
  if (!meta) return false;
  if (meta.isLate === true) return true;
  const status = String(meta.taskStatus || "pending").toLowerCase();
  if (status === "completed") return false;
  const assignedDate = String(meta.assignedDate || "");
  if (!assignedDate) return false;
  return assignedDate < todayIsoDate();
}

export function stripLatePrefix(message: string): string {
  return message.replace(/^\[Late\]\s*/i, "");
}

export function withLatePrefix(message: string): string {
  const base = stripLatePrefix(message);
  return `[Late] ${base}`;
}
