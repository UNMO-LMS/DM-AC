import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  MessageSquare,
  MoreVertical,
  PlusCircle,
  Trash2,
} from "lucide-react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import {
  aiService,
  isValidAiSessionId,
  type AiChatSessionSummary,
} from "../../api/aiService";
import systemIcon from "../../assets/system-icon.png";

function formatRelativeTime(iso: string | Date | undefined): string {
  if (!iso) return "";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "";
  const diffMs = Date.now() - d.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

const PAGE_SIZE = 25;

export const AiChatHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(parseInt(searchParams.get("page") || "1", 10) || 1, 1);

  const [sessions, setSessions] = useState<AiChatSessionSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const load = useCallback(async () => {
    setLoading(true);
    const result = await aiService.listSessions({ page, pageSize: PAGE_SIZE });
    setSessions(result.sessions);
    setTotal(result.total);
    setHasMore(result.hasMore);
    setLoading(false);
  }, [page]);

  useEffect(() => {
    void load();
  }, [load]);

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds(new Set());
    setMenuOpen(false);
  };

  const enterSelectMode = () => {
    setSelectMode(true);
    setSelectedIds(new Set());
    setMenuOpen(false);
  };

  const toggleSelected = (sessionId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(sessionId)) next.delete(sessionId);
      else next.add(sessionId);
      return next;
    });
  };

  const openSession = (sessionId: string) => {
    if (!isValidAiSessionId(sessionId)) return;
    localStorage.setItem("ai_active_session_id_v2", sessionId);
    localStorage.setItem("ai_open_widget_v1", "1");
    navigate("/dashboard");
  };

  const startNew = async () => {
    const created = await aiService.createSession();
    if (created?.id) {
      localStorage.setItem("ai_active_session_id_v2", created.id);
      localStorage.setItem("ai_open_widget_v1", "1");
      navigate("/dashboard");
    }
  };

  const clearAll = async () => {
    setMenuOpen(false);
    if (!window.confirm("Clear all AI chat history? This cannot be undone.")) return;
    await aiService.clearAllSessions();
    exitSelectMode();
    await load();
  };

  const deleteSelected = async () => {
    const ids = Array.from(selectedIds);
    if (!ids.length) return;
    const label = ids.length === 1 ? "this chat" : `${ids.length} chats`;
    if (!window.confirm(`Delete ${label}? This cannot be undone.`)) return;
    await Promise.all(ids.map((id) => aiService.deleteSession(id)));
    exitSelectMode();
    await load();
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <DashboardLayout hideHeader>
      <div className="max-w-3xl mx-auto px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <img src={systemIcon} alt="" className="w-10 h-10 object-contain" />
            <div>
              <h1 className="text-xl font-semibold text-gray-900">AI chat history</h1>
              <p className="text-sm text-gray-500">
                {total} conversation{total === 1 ? "" : "s"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selectMode ? (
              <>
                <button
                  type="button"
                  disabled={selectedIds.size === 0}
                  onClick={() => void deleteSelected()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#8B0000] text-white text-sm font-medium hover:bg-[#730000] disabled:opacity-40 transition-colors"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={2} />
                  Delete selected{selectedIds.size > 0 ? ` (${selectedIds.size})` : ""}
                </button>
                <button
                  type="button"
                  onClick={exitSelectMode}
                  className="inline-flex items-center px-4 py-2 rounded-full border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void startNew()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#8B0000] text-white text-sm font-medium hover:bg-[#730000] transition-colors"
                >
                  <PlusCircle className="w-4 h-4" />
                  New chat
                </button>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setMenuOpen((v) => !v)}
                    className="inline-flex items-center justify-center w-10 h-10 rounded-full border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 transition-colors"
                    title="More options"
                    aria-label="More options"
                    aria-expanded={menuOpen}
                  >
                    <MoreVertical className="w-4 h-4" strokeWidth={2} />
                  </button>
                  {menuOpen && (
                    <>
                      <button
                        type="button"
                        className="fixed inset-0 z-40 cursor-default"
                        aria-label="Close menu"
                        onClick={() => setMenuOpen(false)}
                      />
                      <div className="absolute right-0 top-11 z-50 w-44 bg-white rounded-xl shadow-xl border border-gray-100 py-1.5">
                        <button
                          type="button"
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50 text-left"
                          onClick={enterSelectMode}
                        >
                          Select chats
                        </button>
                        <button
                          type="button"
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-[#8B0000] hover:bg-red-50 text-left"
                          onClick={() => void clearAll()}
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                          Clear all
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center py-16 text-gray-400 gap-2">
              <Loader2 className="w-5 h-5 animate-spin" />
              Loading…
            </div>
          ) : sessions.length === 0 ? (
            <div className="py-16 text-center text-gray-400 text-sm">
              No chat history yet. Start a conversation from AmpraCore AI.
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {sessions.map((s) => {
                const isChecked = selectedIds.has(s.id);
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectMode) toggleSelected(s.id);
                        else openSession(s.id);
                      }}
                      className={`w-full flex items-center gap-3 px-4 py-3.5 text-left transition-colors ${
                        isChecked ? "bg-[#8B0000]/5" : "hover:bg-gray-50"
                      }`}
                    >
                      {selectMode && (
                        <span
                          className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                            isChecked
                              ? "bg-[#8B0000] border-[#8B0000] text-white"
                              : "border-gray-300 bg-white"
                          }`}
                          aria-hidden
                        >
                          {isChecked && (
                            <svg viewBox="0 0 12 12" className="w-3 h-3" fill="none">
                              <path
                                d="M2.5 6.2L4.8 8.5L9.5 3.5"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          )}
                        </span>
                      )}
                      <div className="w-9 h-9 rounded-full bg-red-50 text-[#8B0000] flex items-center justify-center shrink-0">
                        <MessageSquare className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-gray-900 truncate">
                          {s.title || "New chat"}
                        </div>
                        <div className="text-xs text-gray-400 mt-0.5">
                          {s.messageCount} message{s.messageCount === 1 ? "" : "s"} ·{" "}
                          {formatRelativeTime(s.updatedAt)}
                        </div>
                      </div>
                      {!selectMode && <ChevronRight className="w-4 h-4 text-gray-300 shrink-0" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between mt-4">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setSearchParams({ page: String(page - 1) })}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm text-gray-700 hover:bg-gray-100 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </button>
            <span className="text-sm text-gray-500">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={!hasMore}
              onClick={() => setSearchParams({ page: String(page + 1) })}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm text-gray-700 hover:bg-gray-100 disabled:opacity-40"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};
