import React, { useState, useMemo } from "react";
import {
  MessageSquare,
  Search,
  X,
  ChevronRight,
  Mail,
  Briefcase,
  Building,
  Clock,
  ArrowLeft,
} from "lucide-react";
import { dashboardService, type FeedbackSubmissionItem, type DashboardOverview } from "../../api/dashboardService";

import { FeedbackBoard } from "./FeedbackBoard";

interface CustomerFeedbackOverviewProps {
  summary: NonNullable<DashboardOverview["feedbackSummary"]>;
  period: string;
  onPeriodChange: (period: string) => void;
}

const RATING_LABELS: Record<number, string> = {
  1: "Poor",
  2: "Below Average",
  3: "Average",
  4: "Above Average",
  5: "Good",
  6: "Exceptional",
};

const RATING_COLORS: Record<number, { bg: string; text: string; border: string }> = {
  1: { bg: "bg-red-50", text: "text-red-700", border: "border-red-200" },
  2: { bg: "bg-orange-50", text: "text-orange-700", border: "border-orange-200" },
  3: { bg: "bg-yellow-50", text: "text-yellow-700", border: "border-yellow-200" },
  4: { bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-200" },
  5: { bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-200" },
  6: { bg: "bg-purple-50", text: "text-purple-700", border: "border-purple-200" },
};

export const CustomerFeedbackOverview: React.FC<CustomerFeedbackOverviewProps> = ({
  summary,
  period,
  onPeriodChange,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submissions, setSubmissions] = useState<FeedbackSubmissionItem[]>([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | "positive" | "neutral" | "negative">("all");
  const [selectedSubmission, setSelectedSubmission] = useState<FeedbackSubmissionItem | null>(null);

  const fetchSubmissions = async () => {
    setLoadingSubmissions(true);
    try {
      const res = await dashboardService.getFeedbackSubmissions();
      if (res?.ok && Array.isArray(res.submissions)) {
        setSubmissions(res.submissions);
      }
    } catch (err) {
      console.error("Error fetching feedback submissions:", err);
    } finally {
      setLoadingSubmissions(false);
    }
  };

  const handleOpenModal = () => {
    setIsModalOpen(true);
    setSelectedSubmission(null);
    fetchSubmissions();
  };

  // CSV Export
  const handleExportCsv = async () => {
    let itemsToExport = submissions;
    if (itemsToExport.length === 0) {
      try {
        const res = await dashboardService.getFeedbackSubmissions();
        if (res?.ok && Array.isArray(res.submissions)) {
          itemsToExport = res.submissions;
        }
      } catch (e) {
        /* ignore */
      }
    }

    if (itemsToExport.length === 0) return;

    const headers = [
      "Submission Date",
      "Sales Order ID",
      "Customer Name",
      "Email",
      "Position",
      "Company",
      "Customer Service Rating",
      "Quotation Rating",
      "Quality Rating",
      "Delivery Rating",
      "Average Rating",
      "Comments",
    ];

    const rows = itemsToExport.map((sub) => {
      const p = sub.payload || {};
      const r = p.ratings || {};
      const cs = Number(r.customerService || 0);
      const qu = Number(r.quotation || 0);
      const ql = Number(r.quality || 0);
      const dl = Number(r.delivery || 0);
      const validRatings = [cs, qu, ql, dl].filter((n) => n > 0);
      const avg = validRatings.length > 0 ? (validRatings.reduce((a, b) => a + b, 0) / validRatings.length).toFixed(2) : "0";
      const dateStr = sub.submittedAt ? new Date(sub.submittedAt).toLocaleString() : "";

      return [
        `"${dateStr}"`,
        `"${sub.orderId || ""}"`,
        `"${(p.name || "").replace(/"/g, '""')}"`,
        `"${(p.email || "").replace(/"/g, '""')}"`,
        `"${(p.position || "").replace(/"/g, '""')}"`,
        `"${(p.company || "").replace(/"/g, '""')}"`,
        `"${cs > 0 ? RATING_LABELS[cs] || cs : ""}"`,
        `"${qu > 0 ? RATING_LABELS[qu] || qu : ""}"`,
        `"${ql > 0 ? RATING_LABELS[ql] || ql : ""}"`,
        `"${dl > 0 ? RATING_LABELS[dl] || dl : ""}"`,
        `"${avg}"`,
        `"${(p.comments || "").replace(/"/g, '""')}"`,
      ].join(",");
    });

    const csvContent = "data:text/csv;charset=utf-8,\uFEFF" + [headers.join(","), ...rows].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Customer_Feedback_Report_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Filtered submissions list for modal
  const filteredSubmissions = useMemo(() => {
    return submissions.filter((sub) => {
      const p = sub.payload || {};
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        (p.name || "").toLowerCase().includes(q) ||
        (p.email || "").toLowerCase().includes(q) ||
        (p.company || "").toLowerCase().includes(q) ||
        (p.position || "").toLowerCase().includes(q) ||
        (p.comments || "").toLowerCase().includes(q) ||
        String(sub.orderId || "").includes(q);

      if (!matchesSearch) return false;

      const r = p.ratings || {};
      const validRatings = Object.values(r)
        .map(Number)
        .filter((n) => n >= 1 && n <= 6);
      const avg = validRatings.length > 0 ? validRatings.reduce((a, b) => a + b, 0) / validRatings.length : 0;

      if (categoryFilter === "positive") return avg >= 4.5;
      if (categoryFilter === "neutral") return avg >= 2.5 && avg < 4.5;
      if (categoryFilter === "negative") return avg > 0 && avg < 2.5;

      return true;
    });
  }, [submissions, searchQuery, categoryFilter]);

  return (
    <div>
      <FeedbackBoard
        summary={summary}
        period={period}
        onPeriodChange={onPeriodChange}
        onExport={handleExportCsv}
        onView={(filter) => {
          setCategoryFilter(filter);
          handleOpenModal();
        }}
      />

      {/* Submitted Feedbacks Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-gray-100">
            {/* Modal Header */}
            <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xl font-bold text-gray-900">Submitted Customer Feedbacks</h3>
                  <span className="px-2.5 py-0.5 text-xs font-semibold bg-[#FEF2F2] text-[#A00000] rounded-full">
                    {submissions.length} Responses
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  Review customer satisfaction details, ratings, and comments
                </p>
              </div>

              <button
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-full hover:bg-gray-200 text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Search & Filter Controls */}
            <div className="p-4 border-b border-gray-100 bg-white flex flex-wrap items-center justify-between gap-3">
              {/* Search Bar */}
              <div className="relative flex-1 min-w-0 sm:min-w-[240px]">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search by customer name, email, company, order ID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000] transition-all"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery("")}
                    className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* Category Filter Pills */}
              <div className="flex flex-wrap items-center gap-1 bg-gray-100 p-1 rounded-xl text-xs font-semibold max-w-full">
                <button
                  onClick={() => setCategoryFilter("all")}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    categoryFilter === "all" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
                  }`}
                >
                  All ({submissions.length})
                </button>
                <button
                  onClick={() => setCategoryFilter("positive")}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    categoryFilter === "positive" ? "bg-white text-emerald-700 shadow-sm" : "text-gray-500 hover:text-emerald-600"
                  }`}
                >
                  Positive (Good/Exp)
                </button>
                <button
                  onClick={() => setCategoryFilter("neutral")}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    categoryFilter === "neutral" ? "bg-white text-yellow-700 shadow-sm" : "text-gray-500 hover:text-yellow-600"
                  }`}
                >
                  Neutral (Avg)
                </button>
                <button
                  onClick={() => setCategoryFilter("negative")}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    categoryFilter === "negative" ? "bg-white text-red-700 shadow-sm" : "text-gray-500 hover:text-red-600"
                  }`}
                >
                  Negative (Poor/Below)
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 min-h-[350px]">
              {selectedSubmission ? (
                /* Submission Detail View */
                <div className="space-y-6 animate-fade-in">
                  <button
                    onClick={() => setSelectedSubmission(null)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#A00000] hover:underline mb-2"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Back to All Submissions
                  </button>

                  <div className="rounded-2xl border border-gray-200 bg-gray-50/50 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 text-xs font-bold bg-gray-900 text-white rounded-lg">
                            Sales Order #{selectedSubmission.orderId}
                          </span>
                          <span className="text-xs text-gray-500 flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {selectedSubmission.submittedAt
                              ? new Date(selectedSubmission.submittedAt).toLocaleString()
                              : "N/A"}
                          </span>
                        </div>
                        <h4 className="text-lg font-bold text-gray-900 mt-2">
                          {selectedSubmission.payload?.name || "Anonymous Customer"}
                        </h4>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600 mt-1">
                          {selectedSubmission.payload?.email && (
                            <span className="flex items-center gap-1">
                              <Mail className="w-3.5 h-3.5 text-gray-400" />
                              {selectedSubmission.payload.email}
                            </span>
                          )}
                          {selectedSubmission.payload?.company && (
                            <span className="flex items-center gap-1">
                              <Building className="w-3.5 h-3.5 text-gray-400" />
                              {selectedSubmission.payload.company}
                            </span>
                          )}
                          {selectedSubmission.payload?.position && (
                            <span className="flex items-center gap-1">
                              <Briefcase className="w-3.5 h-3.5 text-gray-400" />
                              {selectedSubmission.payload.position}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 4 Ratings Breakdown Cards */}
                  <div>
                    <h5 className="text-sm font-bold text-gray-900 mb-3">Rating Breakdown</h5>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {[
                        { key: "customerService", label: "Customer Service" },
                        { key: "quotation", label: "Quotation" },
                        { key: "quality", label: "Quality" },
                        { key: "delivery", label: "Delivery" },
                      ].map(({ key, label }) => {
                        const val = Number(selectedSubmission.payload?.ratings?.[key] || 0);
                        const rStyle = RATING_COLORS[val] || { bg: "bg-gray-50", text: "text-gray-700", border: "border-gray-200" };
                        const rLabel = RATING_LABELS[val] || "N/A";

                        return (
                          <div key={key} className={`rounded-xl border ${rStyle.border} ${rStyle.bg} p-4`}>
                            <div className="text-xs font-semibold text-gray-600">{label}</div>
                            <div className={`text-xl font-extrabold mt-1 ${rStyle.text}`}>
                              {val > 0 ? `${val} / 6` : "—"}
                            </div>
                            <div className={`text-xs font-medium mt-0.5 ${rStyle.text}`}>{rLabel}</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Comments Box */}
                  <div>
                    <h5 className="text-sm font-bold text-gray-900 mb-2">Customer Comments</h5>
                    <div className="rounded-xl border border-gray-200 bg-white p-4 text-xs text-gray-700 whitespace-pre-wrap min-h-[80px]">
                      {selectedSubmission.payload?.comments?.trim() || (
                        <span className="text-gray-400 italic">No additional comments provided.</span>
                      )}
                    </div>
                  </div>
                </div>
              ) : loadingSubmissions ? (
                <div className="flex items-center justify-center h-48 text-xs font-semibold text-gray-500">
                  Loading feedback submissions...
                </div>
              ) : filteredSubmissions.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-48 text-center">
                  <MessageSquare className="w-10 h-10 text-gray-300 mb-2" />
                  <p className="text-sm font-bold text-gray-700">No feedback submissions found</p>
                  <p className="text-xs text-gray-500 mt-0.5">Try adjusting your search query or category filter.</p>
                </div>
              ) : (
                /* Submissions Table List */
                <div className="space-y-3">
                  {filteredSubmissions.map((sub, idx) => {
                    const p = sub.payload || {};
                    const r = p.ratings || {};
                    const validRatings = Object.values(r)
                      .map(Number)
                      .filter((n) => n >= 1 && n <= 6);
                    const avg = validRatings.length > 0 ? (validRatings.reduce((a, b) => a + b, 0) / validRatings.length).toFixed(1) : "—";

                    return (
                      <div
                        key={idx}
                        onClick={() => setSelectedSubmission(sub)}
                        className="group rounded-xl border border-gray-200 bg-white p-4 hover:border-[#A00000]/40 hover:shadow-md transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 text-[11px] font-bold bg-gray-100 text-gray-800 rounded-md">
                              Order #{sub.orderId}
                            </span>
                            <span className="text-xs font-bold text-gray-900 truncate">
                              {p.name || "Anonymous"}
                            </span>
                            {p.company && (
                              <span className="text-xs text-gray-500">
                                @ {p.company}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-3 text-xs text-gray-500 mt-1.5">
                            {p.email && <span>{p.email}</span>}
                            <span>•</span>
                            <span>
                              {sub.submittedAt ? new Date(sub.submittedAt).toLocaleDateString() : ""}
                            </span>
                          </div>

                          {p.comments && (
                            <p className="text-xs text-gray-600 mt-2 line-clamp-1 italic bg-gray-50 p-1.5 rounded-md">
                              &ldquo;{p.comments}&rdquo;
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-3 shrink-0 justify-between sm:justify-end">
                          <div className="text-right">
                            <div className="text-xs text-gray-500 font-medium">Avg Rating</div>
                            <div className="text-base font-extrabold text-[#A00000]">
                              {avg} <span className="text-xs text-gray-400 font-normal">/ 6</span>
                            </div>
                          </div>

                          <div className="p-2 rounded-lg group-hover:bg-[#A00000] group-hover:text-white text-gray-400 transition-colors">
                            <ChevronRight className="w-5 h-5" />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
