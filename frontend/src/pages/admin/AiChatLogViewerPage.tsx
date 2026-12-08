import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  Search,
  ThumbsUp,
  ThumbsDown,
  Sparkles,
  Bot,
  User,
  ExternalLink,
  X,
  Clock,
  Gauge,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Hash,
} from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { DataTable, type ColumnDef } from "../../components/ui/DataTable";
import {
  adminAiChatHistoryApi,
  type AiChatLogContextType,
  type AiChatLogRow,
  type AiChatFeedbackType,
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
  { value: "thumbs_up", label: "👍 Thumbs Up (Correct)" },
  { value: "thumbs_down", label: "👎 Thumbs Down (Failed / Fix Needed)" },
  { value: "unrated", label: "⏳ Unrated" },
];

const CONFIDENCE_OPTIONS = [
  { value: "", label: "All Confidence Scores" },
  { value: "high", label: "High Confidence (≥ 9.0)" },
  { value: "medium", label: "Medium Confidence (7.0 – 8.9)" },
  { value: "low", label: "Low Confidence (< 7.0)" },
];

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
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-500 border border-gray-200">
        <HelpCircle className="w-3 h-3" />
        Unscored
      </span>
    );
  }

  const num = Number(score);
  if (num >= 9.0) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
        {num.toFixed(1)}/10 High
      </span>
    );
  }
  if (num >= 7.0) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-50 text-sky-700 border border-sky-200 shadow-2xs">
        <Gauge className="w-3 h-3 text-sky-600" />
        {num.toFixed(1)}/10 Moderate
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs">
      <AlertCircle className="w-3 h-3 text-rose-600" />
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

  // Selected row for full modal preview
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

    // Optimistic UI update
    setRows((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, feedback: newFeedback } : r))
    );

    if (inspectRow && inspectRow.id === rowId) {
      setInspectRow((prev) => (prev ? { ...prev, feedback: newFeedback } : null));
    }

    try {
      await adminAiChatHistoryApi.updateFeedback(rowId, newFeedback);
      if (newFeedback === "thumbs_up") {
        toast.success("Marked as Correct (Thumbs Up) 👍");
      } else if (newFeedback === "thumbs_down") {
        toast.success("Marked as Failed (Thumbs Down) 👎");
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

  // Quick feedback counts in current view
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

  const columns: ColumnDef<AiChatLogRow>[] = useMemo(
    () => [
      {
        header: "User Question",
        cell: (row) => (
          <div className="space-y-1.5 py-1 min-w-[280px] max-w-xl">
            <div className="font-semibold text-gray-950 text-[13.5px] leading-relaxed break-words">
              {row.message}
            </div>
            <div className="flex items-center gap-2 text-xs text-gray-500 flex-wrap">
              <span className="inline-flex items-center gap-1 font-medium text-gray-700">
                <User className="w-3 h-3 text-gray-400" />
                {row.userName || `User #${row.userId}`}
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1 text-gray-400">
                <Clock className="w-3 h-3" />
                {fmtWhen(row.createdAt)}
              </span>
              {row.sessionId && (
                <>
                  <span>•</span>
                  <span className="font-mono text-[10px] text-gray-400">
                    sid: {row.sessionId.slice(0, 8)}…
                  </span>
                </>
              )}
            </div>
          </div>
        ),
      },
      {
        header: "Feedback",
        cell: (row) => (
          <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
            <button
              type="button"
              onClick={() => void handleRowFeedbackToggle(row.id, "thumbs_up")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                row.feedback === "thumbs_up"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-gray-100 text-gray-600 hover:bg-emerald-50 hover:text-emerald-700"
              }`}
              title="Mark response as Correct / Helpful"
            >
              <ThumbsUp className="w-3.5 h-3.5" />
              <span>Correct</span>
            </button>

            <button
              type="button"
              onClick={() => void handleRowFeedbackToggle(row.id, "thumbs_down")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                row.feedback === "thumbs_down"
                  ? "bg-rose-600 text-white shadow-xs"
                  : "bg-gray-100 text-gray-600 hover:bg-rose-50 hover:text-rose-700"
              }`}
              title="Mark response as Failed / Needs Fix"
            >
              <ThumbsDown className="w-3.5 h-3.5" />
              <span>Failed</span>
            </button>
          </div>
        ),
      },
      {
        header: "Accuracy / Confidence",
        cell: (row) => renderConfidenceBadge(row.confidenceScore),
      },
      {
        header: "Context",
        cell: (row) => (
          <span className="inline-flex rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700 uppercase tracking-tight">
            {row.contextType || "general"}
          </span>
        ),
      },
      {
        header: "Response Preview & Action",
        cell: (row) => (
          <div className="flex items-center justify-between gap-3 min-w-[200px]">
            <div className="text-xs text-gray-500 line-clamp-2 max-w-[240px]">
              {row.responsePreview || "(No response)"}
            </div>
            <button
              type="button"
              onClick={() => setInspectRow(row)}
              className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50 shrink-0 shadow-2xs cursor-pointer"
            >
              View Full
              <ExternalLink className="w-3 h-3 text-gray-400" />
            </button>
          </div>
        ),
      },
    ],
    [rows]
  );

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <DashboardLayout>
      <div className="p-6 space-y-6">
        {/* Top Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-[#8B0000] text-white flex items-center justify-center shadow-sm">
                <Sparkles className="w-5 h-5" />
              </div>
              <h1 className="text-2xl font-bold text-gray-900">AI Chat & Feedback Logs</h1>
            </div>
            <p className="text-sm text-gray-500 mt-1">
              Audit incoming user questions in bulk, evaluate accuracy scores, and filter by Thumbs Up/Down feedback to train and fix AI responses.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void exportFiltered("csv")}
              disabled={!!exporting}
              className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60 shadow-2xs cursor-pointer"
            >
              {exporting === "csv" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => void exportFiltered("md")}
              disabled={!!exporting}
              className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60 shadow-2xs cursor-pointer"
            >
              {exporting === "md" ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
              Export Markdown
            </button>
          </div>
        </div>

        {/* Quick Metrics Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-tight">Total Questions</span>
              <Hash className="w-4 h-4 text-gray-400" />
            </div>
            <div className="text-2xl font-bold text-gray-900 mt-2">{total.toLocaleString()}</div>
            <div className="text-[11px] text-gray-400 mt-0.5">Logged across all users</div>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-800 uppercase tracking-tight">Correct (Thumbs Up)</span>
              <ThumbsUp className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-bold text-emerald-700 mt-2">{stats.thumbsUp}</div>
            <div className="text-[11px] text-emerald-600 mt-0.5">Verified accurate answers</div>
          </div>

          <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-rose-800 uppercase tracking-tight">Failed (Thumbs Down)</span>
              <ThumbsDown className="w-4 h-4 text-rose-600" />
            </div>
            <div className="text-2xl font-bold text-rose-700 mt-2">{stats.thumbsDown}</div>
            <div className="text-[11px] text-rose-600 mt-0.5">Needs model/context training</div>
          </div>

          <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-sky-800 uppercase tracking-tight">Avg Accuracy Score</span>
              <Gauge className="w-4 h-4 text-sky-600" />
            </div>
            <div className="text-2xl font-bold text-sky-700 mt-2">{stats.avgScore} <span className="text-sm font-normal text-sky-600">/ 10</span></div>
            <div className="text-[11px] text-sky-600 mt-0.5">Calculated confidence score</div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
          {/* Feedback Filter */}
          <label className="flex flex-col gap-1 text-xs font-semibold text-gray-600">
            <span>Feedback Status</span>
            <select
              value={feedbackFilter}
              onChange={(e) => {
                setPage(1);
                setFeedbackFilter(e.target.value as AiChatFeedbackType);
              }}
              className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 bg-white focus:ring-2 focus:ring-[#8B0000]/20 focus:border-[#8B0000]"
            >
              {FEEDBACK_OPTIONS.map((opt) => (
                <option key={opt.value || "all"} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {/* Confidence Score Filter */}
          <label className="flex flex-col gap-1 text-xs font-semibold text-gray-600">
            <span>Accuracy / Confidence</span>
            <select
              value={confidenceTier}
              onChange={(e) => {
                setPage(1);
                setConfidenceTier(e.target.value);
              }}
              className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 bg-white focus:ring-2 focus:ring-[#8B0000]/20 focus:border-[#8B0000]"
            >
              {CONFIDENCE_OPTIONS.map((opt) => (
                <option key={opt.value || "all"} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {/* Context Filter */}
          <label className="flex flex-col gap-1 text-xs font-semibold text-gray-600">
            <span>Context Type</span>
            <select
              value={contextType}
              onChange={(e) => {
                setPage(1);
                setContextType(e.target.value as AiChatLogContextType);
              }}
              className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 bg-white focus:ring-2 focus:ring-[#8B0000]/20 focus:border-[#8B0000]"
            >
              {CONTEXT_OPTIONS.map((opt) => (
                <option key={opt.value || "all"} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {/* From Date */}
          <label className="flex flex-col gap-1 text-xs font-semibold text-gray-600">
            <span>From Date</span>
            <input
              type="date"
              value={from}
              onChange={(e) => {
                setPage(1);
                setFrom(e.target.value);
              }}
              className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 bg-white focus:ring-2 focus:ring-[#8B0000]/20 focus:border-[#8B0000]"
            />
          </label>

          {/* To Date */}
          <label className="flex flex-col gap-1 text-xs font-semibold text-gray-600">
            <span>To Date</span>
            <input
              type="date"
              value={to}
              onChange={(e) => {
                setPage(1);
                setTo(e.target.value);
              }}
              className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 bg-white focus:ring-2 focus:ring-[#8B0000]/20 focus:border-[#8B0000]"
            />
          </label>

          {/* Search Message */}
          <label className="flex flex-col gap-1 text-xs font-semibold text-gray-600 lg:col-span-2">
            <span>Search Questions & Responses</span>
            <div className="flex gap-2">
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && applySearch()}
                placeholder="e.g. Job #201, customer status, quotation..."
                className="flex-1 rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 bg-white focus:ring-2 focus:ring-[#8B0000]/20 focus:border-[#8B0000]"
              />
              <button
                type="button"
                onClick={applySearch}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#8B0000] px-4 py-2 text-sm font-semibold text-white hover:bg-[#700000] shadow-xs cursor-pointer"
              >
                <Search className="w-4 h-4" />
                Search
              </button>
            </div>
          </label>
        </div>

        {/* Main Bulk Questions Data Table */}
        <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-2xs">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-gray-500 gap-3">
              <Loader2 className="w-7 h-7 animate-spin text-[#8B0000]" />
              <span className="text-sm font-medium">Loading user questions & feedback logs…</span>
            </div>
          ) : rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Bot className="w-10 h-10 text-gray-300 mb-2" />
              <h3 className="text-base font-bold text-gray-800">No questions found</h3>
              <p className="text-xs text-gray-500 max-w-sm mt-1">
                No matching chat logs were found for the selected filters.
              </p>
            </div>
          ) : (
            <DataTable columns={columns} data={rows} />
          )}
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between text-sm text-gray-600 gap-4">
          <span className="font-medium">
            Showing {rows.length} of {total.toLocaleString()} question{total === 1 ? "" : "s"}
            {search || contextType || feedbackFilter || confidenceTier || from || to ? " (filtered)" : ""}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-white px-3.5 py-1.5 font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 shadow-2xs cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </button>
            <span className="text-xs font-semibold px-2">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={!hasMore || loading}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-white px-3.5 py-1.5 font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 shadow-2xs cursor-pointer"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Inspect Response Modal */}
      {inspectRow && (
        <div className="fixed inset-0 z-[120] bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl border border-gray-200 overflow-hidden flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#8B0000] text-white flex items-center justify-center">
                  <Bot className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-900">AI Chat Turn #{inspectRow.id}</h3>
                  <p className="text-xs text-gray-500">{fmtWhen(inspectRow.createdAt)} • {inspectRow.userName || `User #${inspectRow.userId}`}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectRow(null)}
                className="p-1.5 rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 overflow-y-auto space-y-5 custom-red-scrollbar">
              {/* Question */}
              <div>
                <label className="text-xs font-bold text-gray-500 uppercase tracking-tight block mb-1.5">
                  User Question
                </label>
                <div className="p-3.5 bg-gray-50 rounded-2xl border border-gray-200 text-sm font-semibold text-gray-900 whitespace-pre-wrap">
                  {inspectRow.message}
                </div>
              </div>

              {/* Accuracy & Score Bar */}
              <div className="flex items-center justify-between gap-4 p-3 bg-gray-50/80 rounded-2xl border border-gray-200">
                <div className="flex items-center gap-3">
                  <div>
                    <span className="text-[11px] text-gray-500 block font-medium">Confidence Score</span>
                    {renderConfidenceBadge(inspectRow.confidenceScore)}
                  </div>
                  <div className="border-l border-gray-200 pl-3">
                    <span className="text-[11px] text-gray-500 block font-medium">Context Type</span>
                    <span className="text-xs font-bold text-gray-800 uppercase">{inspectRow.contextType || "General"}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-gray-500 mr-1">Feedback:</span>
                  <button
                    type="button"
                    onClick={() => void handleRowFeedbackToggle(inspectRow.id, "thumbs_up")}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      inspectRow.feedback === "thumbs_up"
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "bg-white border border-gray-200 text-gray-700 hover:bg-emerald-50 hover:text-emerald-700"
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    Correct
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRowFeedbackToggle(inspectRow.id, "thumbs_down")}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      inspectRow.feedback === "thumbs_down"
                        ? "bg-rose-600 text-white shadow-xs"
                        : "bg-white border border-gray-200 text-gray-700 hover:bg-rose-50 hover:text-rose-700"
                    }`}
                  >
                    <ThumbsDown className="w-3.5 h-3.5" />
                    Failed
                  </button>
                </div>
              </div>

              {/* Full AI Response */}
              <div>
                <label className="text-xs font-bold text-gray-500 uppercase tracking-tight block mb-1.5">
                  Full AI Response
                </label>
                <div className="p-4 bg-white rounded-2xl border border-gray-200 text-sm text-gray-800 leading-relaxed whitespace-pre-wrap font-sans shadow-2xs">
                  {inspectRow.response || "(No response captured)"}
                </div>
              </div>

              {/* Session ID / Metadata */}
              <div className="text-xs text-gray-400 flex items-center justify-between border-t border-gray-100 pt-3">
                <span>Session ID: {inspectRow.sessionId || "N/A"}</span>
                <span>Tokens: {inspectRow.tokensUsed ?? "N/A"}</span>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 border-t border-gray-100 bg-gray-50 flex justify-end">
              <button
                type="button"
                onClick={() => setInspectRow(null)}
                className="px-4 py-2 bg-gray-900 hover:bg-black text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer"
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
