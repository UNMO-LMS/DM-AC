import { useNavigate } from "react-router-dom";
import { ChevronRight, MessageSquare } from "lucide-react";
import type { PageEditHeaderProps } from "./types";

/**
 * Status pill colours keyed by lowercased status (case-insensitive). Unknown
 * statuses fall back to grey so any value still renders.
 */
const STATUS_STYLES: Record<string, { bg: string; dot: string; text: string }> = {
  active: { bg: "#EAF5F0", dot: "#059669", text: "#059669" },
  inactive: { bg: "#FEF2F2", dot: "#DC2626", text: "#DC2626" },
  pending: { bg: "#FFFBEB", dot: "#D97706", text: "#D97706" },
  draft: { bg: "#F3F4F6", dot: "#6B7280", text: "#6B7280" },
};

const FALLBACK_STATUS = { bg: "#F3F4F6", dot: "#6B7280", text: "#6B7280" };

export const PageEditHeader = ({
  breadcrumbs,
  title,
  subtitle,
  status,
  onCancel,
  onSave,
  isSaving = false,
  saveLabel = "Save",
  onCommentsClick,
  commentCount = 0,
}: PageEditHeaderProps) => {
  const navigate = useNavigate();
  const s = STATUS_STYLES[status?.toLowerCase() ?? ""] ?? FALLBACK_STATUS;

  return (
    <div className="mb-6">
      {/* Breadcrumb — last crumb is the non-linked red current page */}
      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-3">
        {breadcrumbs.map((crumb, i) => {
          const isLast = i === breadcrumbs.length - 1;
          return (
            <span key={i} className="flex items-center gap-1.5">
              {i > 0 && <ChevronRight size={12} className="text-gray-300" />}
              {crumb.href && !isLast ? (
                <button
                  type="button"
                  onClick={() => navigate(crumb.href!)}
                  className="hover:text-gray-900 transition-colors uppercase"
                >
                  {crumb.label}
                </button>
              ) : (
                <span className={isLast ? "text-[#A00000]" : ""}>{crumb.label}</span>
              )}
            </span>
          );
        })}
      </div>

      {/* Title row: title + status badge on the left, actions on the right */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-[20px] font-bold text-gray-900 leading-tight">{title}</h1>
            {subtitle && <p className="text-[13px] text-gray-500 mt-0.5">{subtitle}</p>}
          </div>
          {status && (
            <span
              className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium"
              style={{ background: s.bg, color: s.text }}
            >
              <span
                style={{ width: 6, height: 6, borderRadius: "50%", background: s.dot, display: "inline-block" }}
              />
              {status}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {onCommentsClick && (
            <button
              type="button"
              onClick={onCommentsClick}
              className="relative flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
              aria-label="Open comments"
            >
              <MessageSquare size={16} />
              {commentCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold text-white bg-[#A00000] rounded-full">
                  {commentCount}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={isSaving}
            className="px-5 py-2 text-sm font-bold text-white rounded-lg bg-[#A00000] hover:bg-[#800000] transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSaving ? "Saving..." : saveLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
