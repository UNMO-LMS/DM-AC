const STATUS_STYLE: Record<string, { bg: string; text: string; dot: string }> = {
  draft: { bg: "#F3F4F6", text: "#6B7280", dot: "#9CA3AF" },
  pending: { bg: "#FFFBEB", text: "#D97706", dot: "#F59E0B" },
  "in progress": { bg: "#EFF6FF", text: "#2563EB", dot: "#3B82F6" },
  inprogress: { bg: "#EFF6FF", text: "#2563EB", dot: "#3B82F6" },
  passed: { bg: "#ECFDF5", text: "#059669", dot: "#10B981" },
  failed: { bg: "#FEF2F2", text: "#DC2626", dot: "#EF4444" },
};

export function QualityStatusPill({ status }: { status?: string | null }) {
  const key = (status || "pending").toLowerCase();
  const s = STATUS_STYLE[key] ?? STATUS_STYLE.pending;
  const label = status || "Pending";
  return (
    <span
      className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold"
      style={{ background: s.bg, color: s.text }}
    >
      <span className="w-2 h-2 rounded-full" style={{ background: s.dot }} />
      {label}
    </span>
  );
}
