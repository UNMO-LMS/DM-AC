import { useEffect, useState } from "react";
import { supportApiService } from "../../api/supportApiService";
import { ListSkeleton, ProgressBar } from "./openSkeleton";

export interface SupportChat { id: number; title: string; updatedAt: string; ended?: boolean }

const key = (email?: string) => `support_chats_v1:${email || ""}`;

function readChats(email?: string): SupportChat[] {
  try { return JSON.parse(localStorage.getItem(key(email)) || "[]"); } catch { return []; }
}

/** Keeps the first title of a chat and updates its time / ended state. */
export function saveSupportChat(email: string | undefined, id: number, title: string, ended = false) {
  const all = readChats(email);
  const old = all.find((c) => c.id === id);
  const next = { id, title: old?.title || title.slice(0, 60) || `Support chat #${id}`, updatedAt: new Date().toISOString(), ended };
  try { localStorage.setItem(key(email), JSON.stringify([next, ...all.filter((c) => c.id !== id)].slice(0, 30))); } catch { /* storage unavailable */ }
}

export const isEndedChat = (email: string | undefined, id: number) => readChats(email).some((c) => c.id === id && c.ended);

/** Last server list per user, so switching back to Support shows it at once. */
const serverCache = new Map<string, SupportChat[]>();

export function SupportChatList({ email, activeId, refreshKey, search, onOpen }: {
  email?: string;
  activeId: number | null;
  refreshKey: string;
  search: string;
  onOpen: (chat: SupportChat) => void;
}) {
  const [chats, setChats] = useState<SupportChat[]>([]);
  const [loading, setLoading] = useState(() => !!email && !serverCache.has(email));

  useEffect(() => {
    let cancelled = false;
    const merge = (server: SupportChat[]) => {
      const map = new Map(server.map((c) => [c.id, c]));
      readChats(email).forEach((c) => {
        const s = map.get(c.id);
        map.set(c.id, s ? { ...s, ended: s.ended || c.ended } : c);
      });
      return [...map.values()].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    };
    setChats(merge((email && serverCache.get(email)) || []));
    if (email) {
      setLoading(!serverCache.has(email));
      void supportApiService.getConversations(email).then((res) => {
        if (cancelled) return;
        if (res.ok) {
          const server = res.conversations.map((c) => ({
            id: c.id,
            title: c.title || c.snippet || `Support chat #${c.id}`,
            updatedAt: c.updatedAt || c.createdAt,
            ended: c.status !== "open",
          }));
          serverCache.set(email, server);
          setChats(merge(server));
        }
      }).catch(() => { /* keep the chats saved in this browser */ })
        .finally(() => { if (!cancelled) setLoading(false); });
    }
    return () => { cancelled = true; };
  }, [email, refreshKey]);

  const shown = chats.filter((c) => c.title.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <div className="flex-1 overflow-y-auto px-2 py-1 space-y-1 custom-emerald-scrollbar">
      {loading && <><ProgressBar support /><ListSkeleton support /></>}
      {!loading && shown.length === 0 && <div className="px-2 py-4 text-xs text-gray-400 text-center">No previous chats</div>}
      {!loading && shown.map((c) => (
        <button key={c.id} type="button" onClick={() => onOpen(c)}
          className={`sc-row w-full text-left px-2.5 py-2 rounded-xl transition-colors hover:bg-emerald-100 ${c.id === activeId ? "bg-emerald-100" : ""}`}>
          <span className="block truncate text-xs font-medium text-gray-800">{c.title}</span>
          <span className="flex justify-between text-[10px] text-gray-400">
            <span className={c.ended ? "" : "text-emerald-600"}>{c.ended ? "Ended" : "Open"}</span>
            <span>{new Date(c.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
          </span>
        </button>
      ))}
    </div>
  );
}