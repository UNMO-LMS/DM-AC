import { STATUS_CONFIG, STATUS_FALLBACK } from "../../../lib/tableConfig";

interface StatusBadgeProps {
  status?: string | null;
  /** Shown when status is empty (defaults to an em-dash). */
  fallbackLabel?: string;
}

/** Shared status pill used across all entity lists. */
export const StatusBadge = ({ status, fallbackLabel }: StatusBadgeProps) => {
  if (!status) {
    if (fallbackLabel) return <StatusBadge status={fallbackLabel} />;
    return <span className="text-gray-300">—</span>;
  }
  const s = STATUS_CONFIG[status.toLowerCase()] ?? STATUS_FALLBACK;
  const label = status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();

  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium"
      style={{ background: s.bg, color: s.color }}
    >
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: s.dot }} />
      {label}
    </span>
  );
};
