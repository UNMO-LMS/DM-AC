import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Gauge,
  HelpCircle,
  Loader2,
  Search,
  ThumbsDown,
  ThumbsUp,
  User,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import {
  ManagementKpiCards,
  type ManagementKpiCardItem,
} from "../../components/dashboard/ManagementKpiCards";
import { NotificationBellButton } from "../../components/notifications/NotificationBellButton";
import {
  adminAiChatHistoryApi,
  type AiChatFeedbackType,
  type AiChatLogContextType,
  type AiChatLogRow,
} from "../../api/adminAiChatHistoryService";

const PAGE_SIZE = 50;

const CONTEXT_OPTIONS: { value: AiChatLogContextType; label: string }[] = [
  { value: "", label: "All Contexts" },
  { value: "job", label: "Job" },
  { value: "sales_order", label: "Sales Order" },
  { value: "quotation", label: "Quotation" },
  { value: "purchase_order", label: "Purchase Order" },
  { value: "customer", label: "Customer" },
  { value: "vendor", label: "Vendor" },
  { value: "machine", label: "Machine" },
  { value: "invoice", label: "Invoice" },
  { value: "delivery", label: "Delivery" },
  { value: "greeting", label: "Greeting" },
  { value: "quick", label: "Quick Action" },
  { value: "general", label: "General" },
];

const FEEDBACK_OPTIONS: { value: AiChatFeedbackType; label: string }[] = [
  { value: "", label: "All Feedback" },
  { value: "thumbs_up", label: "Thumbs Up (Correct)" },
  { value: "thumbs_down", label: "Thumbs Down (Failed)" },
  { value: "unrated", label: "Unrated" },
];

const CONFIDENCE_OPTIONS = [
  { value: "", label: "All Confidence" },
  { value: "high", label: "High (≥ 9.0)" },
  { value: "medium", label: "Medium (7.0 – 8.9)" },
  { value: "low", label: "Low (< 7.0)" },
];

const flatSpark = (val: number) => [val, val, val, val, val, val, val];

function fmtWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function renderConfidenceBadge(score: number | null) {
  if (score == null) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-gray-100 text-gray-500">
        <HelpCircle className="w-3 h-3" />
        Unscored
      </span>
    );
  }

  const num = Number(score);
  if (num >= 9.0) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-[#DCFCE7] text-[#15803D]">
        <CheckCircle2 className="w-3 h-3" />
        {num.toFixed(1)}/10 High
      </span>
    );
  }
  if (num >= 7.0) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-[#EFF6FF] text-[#2563EB]">
        <Gauge className="w-3 h-3" />
        {num.toFixed(1)}/10 Moderate
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-[#FEE2E2] text-[#DC2626]">
      <AlertCircle className="w-3 h-3" />
      {num.toFixed(1)}/10 Low
    </span>
  );
}

export const AiChatLogViewerPage: React.FC = () => {
  const [rows, setRows] = useState<AiChatLogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<"csv" | "md" | null>(null);
  const [inspectRow, setInspectRow] = useState<AiChatLogRow | null>(null);

  const [contextType, setContextType] = useState<AiChatLogContextType>("");
  const [feedbackFilter, setFeedbackFilter] = useState<AiChatFeedbackType>("");
  const [confidenceTier, setConfidenceTier] = useState<string>("");
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const minConfidence = useMemo(() => {
    if (confidenceTier === "high") return 9.0;
    if (confidenceTier === "medium") return 7.0;
    return undefined;
  }, [confidenceTier]);

  const maxConfidence = useMemo(() => {
    if (confidenceTier === "medium") return 8.99;
    if (confidenceTier === "low") return 6.99;
    return undefined;
  }, [confidenceTier]);

  const filters = useMemo(
    () => ({
      page,
      pageSize: PAGE_SIZE,
      contextType: contextType || undefined,
      feedback: feedbackFilter || undefined,
      minConfidence,
      maxConfidence,
      search: search || undefined,
      from: from || undefined,
      to: to || undefined,
    }),
    [page, contextType, feedbackFilter, minConfidence, maxConfidence, search, from, to]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await adminAiChatHistoryApi.list(filters);
      setRows(result.rows || []);
      setTotal(result.total || 0);
      setHasMore(!!result.hasMore);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load AI chat history");
      setRows([]);
      setTotal(0);
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    void load();
  }, [load]);

  const applySearch = () => {
    setPage(1);
    setSearch(searchInput.trim());
  };

  const handleRowFeedbackToggle = async (
    rowId: number,
    feedbackType: "thumbs_up" | "thumbs_down"
  ) => {
    const targetRow = rows.find((r) => r.id === rowId);
    if (!targetRow) return;
    const newFeedback = targetRow.feedback === feedbackType ? null : feedbackType;

    setRows((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, feedback: newFeedback } : r))
    );
    if (inspectRow && inspectRow.id === rowId) {
      setInspectRow((prev) => (prev ? { ...prev, feedback: newFeedback } : null));
    }

    try {
      await adminAiChatHistoryApi.updateFeedback(rowId, newFeedback);
      if (newFeedback === "thumbs_up") {
        toast.success("Marked as Correct (Thumbs Up)");
      } else if (newFeedback === "thumbs_down") {
        toast.success("Marked as Failed (Thumbs Down)");
      } else {
        toast.success("Feedback cleared");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to save feedback");
      void load();
    }
  };

  const exportFiltered = async (format: "csv" | "md") => {
    setExporting(format);
    try {
      if (format === "csv") {
        await adminAiChatHistoryApi.downloadCsv({
          contextType: contextType || undefined,
          feedback: feedbackFilter || undefined,
          minConfidence,
          maxConfidence,
          search: search || undefined,
          from: from || undefined,
          to: to || undefined,
        });
        toast.success("CSV downloaded");
      } else {
        await adminAiChatHistoryApi.downloadMarkdown({
          contextType: contextType || undefined,
          feedback: feedbackFilter || undefined,
          minConfidence,
          maxConfidence,
          search: search || undefined,
          from: from || undefined,
          to: to || undefined,
        });
        toast.success("Markdown downloaded");
      }
    } catch (err: any) {
      toast.error(err?.message || "Export failed");
    } finally {
      setExporting(null);
    }
  };

  const stats = useMemo(() => {
    let thumbsUp = 0;
    let thumbsDown = 0;
    let unrated = 0;
    let totalScore = 0;
    let scoreCount = 0;

    for (const r of rows) {
      if (r.feedback === "thumbs_up") thumbsUp++;
      else if (r.feedback === "thumbs_down") thumbsDown++;
      else unrated++;

      if (r.confidenceScore != null) {
        totalScore += Number(r.confidenceScore);
        scoreCount++;
      }
    }

    const avgScore = scoreCount > 0 ? (totalScore / scoreCount).toFixed(1) : "—";
    return { thumbsUp, thumbsDown, unrated, avgScore };
  }, [rows]);

  const kpiCards: ManagementKpiCardItem[] = [
    {
      id: "",
      label: "All Questions",
      count: total,
      amount: "All logged turns",
      sparklineData: flatSpark(total),
      accentColor: "#9E0000",
      activeBackground: "linear-gradient(135deg, #A80000 0%, #8A0000 100%)",
    },
    {
      id: "thumbs_up",
      label: "Correct (Thumbs Up)",
      count: stats.thumbsUp,
      amount: "Verified answers",
      sparklineData: flatSpark(stats.thumbsUp),
      accentColor: "#15803D",
      activeBackground: "linear-gradient(135deg, #16A34A 0%, #15803D 100%)",
    },
    {
      id: "thumbs_down",
      label: "Failed (Thumbs Down)",
      count: stats.thumbsDown,
      amount: "Needs fix",
      sparklineData: flatSpark(stats.thumbsDown),
      accentColor: "#C81E1E",
      activeBackground: "linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)",
    },
    {
      id: "unrated",
      label: "Unrated",
      count: stats.unrated,
      amount: "Pending review",
      sparklineData: flatSpark(stats.unrated),
      accentColor: "#C26D1F",
      activeBackground: "linear-gradient(135deg, #D97706 0%, #B45309 100%)",
    },
    {
      id: "avg",
      label: "Avg Accuracy",
      count: stats.avgScore === "—" ? "—" : `${stats.avgScore}/10`,
      amount: "Confidence score",
      sparklineData: flatSpark(
        stats.avgScore === "—" ? 0 : Number(stats.avgScore)
      ),
      accentColor: "#2563EB",
      activeBackground: "linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)",
    },
  ];

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <DashboardLayout hideHeader>
      <div className="p-4 sm:p-6 lg:p-8 w-full max-w-[1600px] mx-auto space-y-5">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-[22px] sm:text-[24px] font-bold text-[#111827] tracking-tight leading-tight">
              AI Chat & Feedback Logs
            </h1>
            <p className="text-[13px] text-gray-500 mt-0.5">
              Audit user questions, evaluate accuracy scores, and review feedback
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            <NotificationBellButton />
            <button
              type="button"
              onClick={() => void exportFiltered("csv")}
              disabled={!!exporting}
              className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border border-gray-200 bg-white text-[13px] font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60 shadow-[0_1px_2px_rgba(16,24,40,0.02)] cursor-pointer"
            >
              {exporting === "csv" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4 text-gray-500" />
              )}
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => void exportFiltered("md")}
              disabled={!!exporting}
              className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border border-gray-200 bg-white text-[13px] font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60 shadow-[0_1px_2px_rgba(16,24,40,0.02)] cursor-pointer"
            >
              {exporting === "md" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileText className="w-4 h-4 text-gray-500" />
              )}
              Export Markdown
            </button>
          </div>
        </div>

        {/* 5 KPI Sparkline Cards */}
        <ManagementKpiCards
          cards={kpiCards}
          activeId={feedbackFilter}
          onSelect={(id) => {
            if (id === "avg") return;
            setPage(1);
            setFeedbackFilter(id as AiChatFeedbackType);
          }}
        />

        {/* Search + Filter Bar */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
          <div className="relative flex-1 min-w-0 flex gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && applySearch()}
                placeholder="Search questions & responses..."
                className="w-full h-10 pl-10 pr-9 rounded-lg bg-white border border-gray-200 text-[13px] text-gray-800 placeholder:text-gray-400 focus:outline-none focus:border-[#9E0000]/50 focus:ring-2 focus:ring-[#9E0000]/10 transition-all shadow-[0_1px_2px_rgba(16,24,40,0.02)]"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    setSearch("");
                    setPage(1);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={applySearch}
              className="h-10 px-4 rounded-lg bg-[#9E0000] hover:bg-[#820000] text-white text-[13px] font-semibold transition-colors cursor-pointer shrink-0"
            >
              Search
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={feedbackFilter}
              onChange={(e) => {
                setPage(1);
                setFeedbackFilter(e.target.value as AiChatFeedbackType);
              }}
              aria-label="Feedback filter"
              className="h-10 px-3 rounded-lg bg-white border border-gray-200 text-[13px] font-medium text-gray-700 focus:outline-none focus:border-[#9E0000]/50 cursor-pointer"
            >
              {FEEDBACK_OPTIONS.map((opt) => (
                <option key={opt.value || "all"} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              value={confidenceTier}
              onChange={(e) => {
                setPage(1);
                setConfidenceTier(e.target.value);
              }}
              aria-label="Confidence filter"
              className="h-10 px-3 rounded-lg bg-white border border-gray-200 text-[13px] font-medium text-gray-700 focus:outline-none focus:border-[#9E0000]/50 cursor-pointer"
            >
              {CONFIDENCE_OPTIONS.map((opt) => (
                <option key={opt.value || "all"} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              value={contextType}
              onChange={(e) => {
                setPage(1);
                setContextType(e.target.value as AiChatLogContextType);
              }}
              aria-label="Context filter"
              className="h-10 px-3 rounded-lg bg-white border border-gray-200 text-[13px] font-medium text-gray-700 focus:outline-none focus:border-[#9E0000]/50 cursor-pointer"
            >
              {CONTEXT_OPTIONS.map((opt) => (
                <option key={opt.value || "all"} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={from}
              onChange={(e) => {
                setPage(1);
                setFrom(e.target.value);
              }}
              aria-label="From date"
              className="h-10 px-2.5 rounded-lg bg-white border border-gray-200 text-[12.5px] text-gray-700 focus:outline-none focus:border-[#9E0000]/50"
            />
            <input
              type="date"
              value={to}
              onChange={(e) => {
                setPage(1);
                setTo(e.target.value);
              }}
              aria-label="To date"
              className="h-10 px-2.5 rounded-lg bg-white border border-gray-200 text-[12.5px] text-gray-700 focus:outline-none focus:border-[#9E0000]/50"
            />
          </div>
        </div>

        {/* Table Card */}
        <div className="bg-white rounded-[12px] border border-gray-200/90 shadow-[0_1px_2px_rgba(16,24,40,0.03)] overflow-hidden">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-gray-500 gap-3">
              <Loader2 className="w-7 h-7 animate-spin text-[#9E0000]" />
              <span className="text-[13px] font-medium">
                Loading user questions & feedback logs…
              </span>
            </div>
          ) : rows.length === 0 ? (
            <div className="py-16 px-4 text-center">
              <Bot className="w-10 h-10 text-gray-300 mx-auto mb-2" />
              <p className="text-[14px] font-semibold text-gray-700">
                No questions found
              </p>
              <p className="text-[12.5px] text-gray-400 mt-1">
                No matching chat logs were found for the selected filters.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-200/80 bg-[#FAFAFA]">
                      <th className="py-3 px-4 text-[12px] font-medium text-gray-500 tracking-tight">
                        User Question
                      </th>
                      <th className="py-3 px-4 text-[12px] font-medium text-gray-500 tracking-tight whitespace-nowrap">
                        Feedback
                      </th>
                      <th className="py-3 px-4 text-[12px] font-medium text-gray-500 tracking-tight whitespace-nowrap">
                        Confidence
                      </th>
                      <th className="py-3 px-4 text-[12px] font-medium text-gray-500 tracking-tight whitespace-nowrap">
                        Context
                      </th>
                      <th className="py-3 px-4 text-[12px] font-medium text-gray-500 tracking-tight">
                        Response Preview
                      </th>
                      <th className="py-3 px-4 text-[12px] font-medium text-gray-500 tracking-tight text-center whitespace-nowrap">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr
                        key={row.id}
                        onClick={() => setInspectRow(row)}
                        className="border-b border-gray-100 last:border-b-0 hover:bg-gray-50/70 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4 align-middle min-w-[260px] max-w-xl">
                          <div className="font-semibold text-[#111827] text-[13px] leading-snug break-words">
                            {row.message}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-gray-400 mt-1 flex-wrap">
                            <span className="inline-flex items-center gap-1 font-medium text-gray-600">
                              <User className="w-3 h-3 text-gray-400" />
                              {row.userName || `User #${row.userId}`}
                            </span>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {fmtWhen(row.createdAt)}
                            </span>
                            {row.sessionId && (
                              <>
                                <span>•</span>
                                <span className="font-mono text-[10px]">
                                  sid: {row.sessionId.slice(0, 8)}…
                                </span>
                              </>
                            )}
                          </div>
                        </td>
                        <td
                          className="py-3 px-4 align-middle whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                void handleRowFeedbackToggle(row.id, "thumbs_up")
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11.5px] font-semibold transition-all cursor-pointer ${
                                row.feedback === "thumbs_up"
                                  ? "bg-[#15803D] text-white"
                                  : "bg-gray-100 text-gray-600 hover:bg-emerald-50 hover:text-emerald-700"
                              }`}
                              title="Mark response as Correct / Helpful"
                            >
                              <ThumbsUp className="w-3.5 h-3.5" />
                              <span>Correct</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleRowFeedbackToggle(row.id, "thumbs_down")
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11.5px] font-semibold transition-all cursor-pointer ${
                                row.feedback === "thumbs_down"
                                  ? "bg-[#DC2626] text-white"
                                  : "bg-gray-100 text-gray-600 hover:bg-rose-50 hover:text-rose-700"
                              }`}
                              title="Mark response as Failed / Needs Fix"
                            >
                              <ThumbsDown className="w-3.5 h-3.5" />
                              <span>Failed</span>
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4 align-middle whitespace-nowrap">
                          {renderConfidenceBadge(row.confidenceScore)}
                        </td>
                        <td className="py-3 px-4 align-middle whitespace-nowrap">
                          <span className="inline-flex rounded-full bg-gray-100 px-2.5 py-0.5 text-[11.5px] font-semibold text-gray-700 uppercase tracking-tight">
                            {row.contextType || "general"}
                          </span>
                        </td>
                        <td className="py-3 px-4 align-middle min-w-[200px] max-w-[260px]">
                          <div className="text-[12.5px] text-gray-500 line-clamp-2">
                            {row.responsePreview || "(No response)"}
                          </div>
                        </td>
                        <td
                          className="py-3 px-4 align-middle text-center whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => setInspectRow(row)}
                            className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2.5 py-1 text-[12px] font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                          >
                            View Full
                            <ExternalLink className="w-3 h-3 text-gray-400" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              <div className="flex flex-wrap items-center justify-between px-4 py-3 border-t border-gray-100 text-[12.5px] text-gray-500 gap-3">
                <span>
                  Showing {rows.length} of {total.toLocaleString()} question
                  {total === 1 ? "" : "s"}
                  {search || contextType || feedbackFilter || confidenceTier || from || to
                    ? " (filtered)"
                    : ""}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1 || loading}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-[12.5px] font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Previous
                  </button>
                  <span className="text-[12px] font-semibold text-gray-700 px-2 tabular-nums">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={!hasMore || loading}
                    onClick={() => setPage((p) => p + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-[12.5px] font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 cursor-pointer"
                  >
                    Next
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Inspect Response Modal */}
      {inspectRow && (
        <div className="fixed inset-0 z-[120] bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl border border-gray-200 overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#9E0000] text-white flex items-center justify-center">
                  <Bot className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-900">
                    AI Chat Turn #{inspectRow.id}
                  </h3>
                  <p className="text-xs text-gray-500">
                    {fmtWhen(inspectRow.createdAt)} •{" "}
                    {inspectRow.userName || `User #${inspectRow.userId}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectRow(null)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              <div>
                <label className="text-xs font-bold text-gray-500 uppercase tracking-tight block mb-1.5">
                  User Question
                </label>
                <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 text-sm font-semibold text-gray-900 whitespace-pre-wrap">
                  {inspectRow.message}
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 p-3 bg-gray-50/80 rounded-xl border border-gray-200">
                <div className="flex items-center gap-3">
                  <div>
                    <span className="text-[11px] text-gray-500 block font-medium">
                      Confidence Score
                    </span>
                    {renderConfidenceBadge(inspectRow.confidenceScore)}
                  </div>
                  <div className="border-l border-gray-200 pl-3">
                    <span className="text-[11px] text-gray-500 block font-medium">
                      Context Type
                    </span>
                    <span className="text-xs font-bold text-gray-800 uppercase">
                      {inspectRow.contextType || "General"}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-gray-500 mr-1">Feedback:</span>
                  <button
                    type="button"
                    onClick={() =>
                      void handleRowFeedbackToggle(inspectRow.id, "thumbs_up")
                    }
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      inspectRow.feedback === "thumbs_up"
                        ? "bg-[#15803D] text-white"
                        : "bg-white border border-gray-200 text-gray-700 hover:bg-emerald-50 hover:text-emerald-700"
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    Correct
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleRowFeedbackToggle(inspectRow.id, "thumbs_down")
                    }
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      inspectRow.feedback === "thumbs_down"
                        ? "bg-[#DC2626] text-white"
                        : "bg-white border border-gray-200 text-gray-700 hover:bg-rose-50 hover:text-rose-700"
                    }`}
                  >
                    <ThumbsDown className="w-3.5 h-3.5" />
                    Failed
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-gray-500 uppercase tracking-tight block mb-1.5">
                  Full AI Response
                </label>
                <div className="p-4 bg-white rounded-xl border border-gray-200 text-sm text-gray-800 leading-relaxed whitespace-pre-wrap font-sans">
                  {inspectRow.response || "(No response captured)"}
                </div>
              </div>

              <div className="text-xs text-gray-400 flex items-center justify-between border-t border-gray-100 pt-3">
                <span>Session ID: {inspectRow.sessionId || "N/A"}</span>
                <span>Tokens: {inspectRow.tokensUsed ?? "N/A"}</span>
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-gray-100 bg-gray-50 flex justify-end">
              <button
                type="button"
                onClick={() => setInspectRow(null)}
                className="px-4 py-2 bg-gray-900 hover:bg-black text-white text-xs font-bold rounded-lg transition-all cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};
