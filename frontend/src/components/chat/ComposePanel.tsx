import React, { useEffect, useState } from "react";
import { Button, Input } from "antd";
import { Check, Search, X } from "lucide-react";
import toast from "react-hot-toast";
import { useChat } from "../../contexts/ChatContext";
import { ChatAvatar } from "./ChatAvatar";
import type { ChatUser } from "../../types/chat.types";

export type ComposeMode = "chat" | "group";

/** Which "new" panel is open in the sidebar. Only one of the two can be open. */
export function useCompose() {
  const { newChatOpen, newGroupOpen, setNewChatOpen, setNewGroupOpen } = useChat();
  const mode: ComposeMode | null = newGroupOpen ? "group" : newChatOpen ? "chat" : null;
  const show = (next: ComposeMode | null) => {
    setNewChatOpen(next === "chat");
    setNewGroupOpen(next === "group");
  };
  return { mode, show };
}

const FIELD = "!h-[34px] !rounded-[10px] !border-[var(--tc-selected)] !text-[12px]";

export const ComposePanel: React.FC<{ mode: ComposeMode }> = ({ mode }) => {
  const { searchUsers, startDirectChat, createGroup } = useChat();
  const { show } = useCompose();
  const isGroup = mode === "group";
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<ChatUser[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);

  // An empty search lists everyone, so people show as soon as the panel opens.
  useEffect(() => {
    let stale = false;
    const timer = window.setTimeout(
      () => {
        searchUsers(query.trim())
          .then((list) => {
            if (stale) return;
            setUsers(list);
            setFailed(false);
          })
          .catch(() => {
            if (!stale) setFailed(true);
          });
      },
      query ? 200 : 0
    );
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [query, attempt, searchUsers]);

  const canCreate = Boolean(name.trim()) && selected.length >= 2;

  const pick = async (id: number) => {
    if (isGroup) {
      setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
      return;
    }
    setBusy(true);
    const roomId = await startDirectChat(id);
    setBusy(false);
    if (roomId) show(null);
  };

  const create = async () => {
    if (!name.trim() || selected.length < 2) {
      toast.error(!name.trim() ? "Please enter a name for the new group." : "Please select at least 2 members.", {
        id: "new-group-check",
      });
      return;
    }
    setBusy(true);
    const roomId = await createGroup(name.trim(), selected);
    setBusy(false);
    if (roomId) show(null);
  };

  const title = isGroup ? "New Group" : "New conversation";
  const note = "px-3 py-10 text-center text-[length:var(--tc-text-body)] text-[var(--tc-muted)]";

  return (
    <section
      aria-label={title}
      onKeyDown={(e) => e.key === "Escape" && show(null)}
      className="tc-list tc-fade w-full h-full flex flex-col min-h-0"
    >
      <div className="h-[46px] shrink-0 pl-4 pr-[11px] flex items-center justify-between">
        <h2 className="m-0 text-[13px] font-bold text-[var(--tc-heading)]">{title}</h2>
        <Button type="text" size="small" aria-label="Close" icon={<X className="w-4 h-4" />} onClick={() => show(null)} />
      </div>

      <div className="shrink-0 px-[11px] pb-3 flex flex-col gap-2 border-b border-[var(--tc-list-divider)]">
        {isGroup && (
          <Input autoFocus className={FIELD} aria-label="Group name" placeholder="Group name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        )}
        <Input
          autoFocus={!isGroup}
          allowClear
          className={FIELD}
          aria-label="Search people"
          placeholder="Search people..."
          prefix={<Search className="w-3.5 h-3.5 mr-1 text-[var(--tc-muted)]" />}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto py-[5px] px-[5px] tc-scroll">
        {failed ? (
          <div className={note}>
            People could not be loaded.
            <Button type="link" size="small" onClick={() => setAttempt((n) => n + 1)}>Try again</Button>
          </div>
        ) : users === null ? (
          <div className={note} role="status">Loading people...</div>
        ) : users.length === 0 ? (
          <div className={note}>{query ? "No people match your search" : "No people found"}</div>
        ) : (
          users.map((u) => {
            const on = isGroup && selected.includes(u.id);
            return (
              <button
                key={u.id}
                type="button"
                disabled={busy}
                aria-pressed={isGroup ? on : undefined}
                onClick={() => void pick(u.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-[3px] text-left cursor-pointer disabled:cursor-wait ${
                  on ? "bg-[var(--tc-selected)]" : "hover:bg-[var(--tc-row-hover)]"
                }`}
              >
                <ChatAvatar name={u.fullName} src={u.profileImage} avatarPresetId={(u as ChatUser & { avatarPresetId?: string | null }).avatarPresetId} />
                <span className="flex-1 min-w-0">
                  <span className="block truncate text-[length:var(--tc-text-title)] font-semibold text-[var(--tc-heading)]">{u.fullName}</span>
                  {u.role && <span className="block truncate text-[length:var(--tc-text-body)] capitalize text-[var(--tc-muted)]">{u.role.replace(/_/g, " ")}</span>}
                </span>
                {on && <Check className="w-4 h-4 shrink-0 text-[var(--tc-primary)]" />}
              </button>
            );
          })
        )}
      </div>

      {isGroup && (
        <div className="shrink-0 px-[11px] py-3 flex items-center justify-end gap-2">
          {selected.length > 0 && (
            <span className="mr-auto text-[length:var(--tc-text-small)] text-[var(--tc-muted)]">
              {selected.length === 1 ? "Select 1 more" : `${selected.length} selected`}
            </span>
          )}
          <Button type="text" className="!font-semibold" onClick={() => show(null)}>Cancel</Button>
          <Button
            type="primary"
            className={`!font-semibold ${canCreate ? "" : "!bg-black/[0.04] !border-[#d9d9d9] !text-black/25 !shadow-none"}`}
            loading={busy}
            aria-disabled={!canCreate}
            onClick={() => void create()}
          >
            Create group
          </Button>
        </div>
      )}
    </section>
  );
};
