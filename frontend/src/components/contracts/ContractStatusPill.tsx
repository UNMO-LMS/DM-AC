const STATUS_STYLE: Record<string, { bg: string; text: string; dot: string }> = {
  pending: { bg: "#FFFBEB", text: "#D97706", dot: "#F59E0B" },
  approved: { bg: "#ECFDF5", text: "#059669", dot: "#10B981" },
  cancelled: { bg: "#FEF2F2", text: "#DC2626", dot: "#EF4444" },
  rejected: { bg: "#FEF2F2", text: "#B91C1C", dot: "#DC2626" },
  draft: { bg: "#F3F4F6", text: "#6B7280", dot: "#9CA3AF" },
};

export function getContractStatusAppearance(status?: string | null): {
  bg: string;
  text: string;
  dot: string;
  label: string;
} {
  const key = (status || "pending").toLowerCase();
  const s = STATUS_STYLE[key] ?? STATUS_STYLE.pending;
  const label = status ? status.charAt(0).toUpperCase() + status.slice(1) : "Pending";
  return { ...s, label };
}

export function ContractStatusPill({ status }: { status?: string | null }) {
  const { bg, text, dot, label } = getContractStatusAppearance(status);
  return (
    <span
      className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold"
      style={{ background: bg, color: text }}
    >
      <span className="w-2 h-2 rounded-full" style={{ background: dot }} />
      {label}
    </span>
  );
}
