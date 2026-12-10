import React from "react";

const STATUS_STYLE: Record<string, { bg: string; text: string; dot: string }> = {
  draft: { bg: "#FFFBEB", text: "#D97706", dot: "#F59E0B" },
  sent: { bg: "#EFF6FF", text: "#2563EB", dot: "#3B82F6" },
  answered: { bg: "#ECFDF5", text: "#059669", dot: "#10B981" },
  closed: { bg: "#F3F4F6", text: "#6B7280", dot: "#9CA3AF" },
};

interface Props {
  status?: string | null;
  /** Kept for callers that previously changed status inline — ignored (read-only pill). */
  onChange?: (status: string) => void;
}

/** Read-only status chip — clicking the row opens the RFQ (no dropdown). */
export const RfqStatusPill: React.FC<Props> = ({ status }) => {
  const key = (status || "draft").toLowerCase();
  const style = STATUS_STYLE[key] ?? STATUS_STYLE.draft;
  const label = status ? status.charAt(0).toUpperCase() + status.slice(1).toLowerCase() : "Draft";

  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold"
      style={{ backgroundColor: style.bg, color: style.text }}
    >
      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: style.dot }} />
      {label}
    </span>
  );
};
