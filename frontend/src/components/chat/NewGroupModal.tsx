import React, { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { ChatAvatar } from "./ChatAvatar";
import type { ChatUser } from "../../types/chat.types";

export const NewGroupModal: React.FC = () => {
  const { newGroupOpen, setNewGroupOpen, searchUsers, createGroup } = useChat();
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<ChatUser[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!newGroupOpen) {
      setName("");
      setQuery("");
      setSelected([]);
      return;
    }
    if (query.length < 1) {
      setUsers([]);
      return;
    }
    const t = setTimeout(() => {
      searchUsers(query).then(setUsers);
    }, 200);
    return () => clearTimeout(t);
  }, [query, newGroupOpen, searchUsers]);

  if (!newGroupOpen) return null;

  const toggle = (id: number) => {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };

  const handleCreate = async () => {
    if (!name.trim() || selected.length < 2) return;
    setSaving(true);
    await createGroup(name.trim(), selected);
    setSaving(false);
    setNewGroupOpen(false);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-[24px] shadow-[0_12px_32px_rgba(0,0,0,0.16)] w-full max-w-md max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between p-4 border-b border-[#EEEEEF]">
          <h3 className="font-semibold text-[#1A1A1A]">New group</h3>
          <button type="button" onClick={() => setNewGroupOpen(false)} className="text-[#6B7280]">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 space-y-3 border-b border-[#EEEEEF]">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Group name"
            className="w-full px-4 py-2.5 rounded-full bg-[#F7F7F8] text-sm outline-none"
          />
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6B7280]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Add participants…"
              className="w-full pl-9 pr-3 py-2 rounded-full bg-[#F7F7F8] text-sm outline-none"
            />
          </div>
          {selected.length > 0 && (
            <p className="text-xs text-[#6B7280]">{selected.length} selected</p>
          )}
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {users.map((u) => (
            <button
              key={u.id}
              type="button"
              onClick={() => toggle(u.id)}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl ${
                selected.includes(u.id) ? "bg-[#FCEAEA]" : "hover:bg-[#F7F7F8]"
              }`}
            >
              <ChatAvatar name={u.fullName} src={u.profileImage} size="sm" />
              <span className="text-sm font-medium flex-1 text-left">{u.fullName}</span>
              {selected.includes(u.id) && (
                <span className="text-[#A00000] text-xs font-bold">✓</span>
              )}
            </button>
          ))}
        </div>
        <div className="p-4 border-t border-[#EEEEEF]">
          {selected.length > 0 && selected.length < 2 && (
            <p className="text-xs text-amber-600 font-medium mb-2 text-center">
              Please select at least 2 members
            </p>
          )}
          <button
            type="button"
            disabled={!name.trim() || selected.length < 2 || saving}
            onClick={handleCreate}
            className="w-full py-2.5 rounded-full bg-[#A00000] text-white font-semibold text-sm hover:bg-[#8A0000] disabled:bg-[#E8E8EA] disabled:cursor-not-allowed"
          >
            Create group
          </button>
        </div>
      </div>
    </div>
  );
};

export const NewChatModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { searchUsers, startDirectChat } = useChat();
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<ChatUser[]>([]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setUsers([]);
      return;
    }
    if (query.length < 1) {
      setUsers([]);
      return;
    }
    const t = setTimeout(() => searchUsers(query).then(setUsers), 200);
    return () => clearTimeout(t);
  }, [query, open, searchUsers]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-[24px] shadow-[0_12px_32px_rgba(0,0,0,0.16)] w-full max-w-md max-h-[70vh] flex flex-col">
        <div className="flex items-center justify-between p-4 border-b border-[#EEEEEF]">
          <h3 className="font-semibold text-[#1A1A1A]">New conversation</h3>
          <button type="button" onClick={onClose} className="text-[#6B7280]">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 border-b border-[#EEEEEF]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6B7280]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search people…"
              autoFocus
              className="w-full pl-9 pr-3 py-2 rounded-full bg-[#F7F7F8] text-sm outline-none"
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {users.map((u) => (
            <button
              key={u.id}
              type="button"
              onClick={async () => {
                await startDirectChat(u.id);
                onClose();
              }}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-[#FCEAEA]"
            >
              <ChatAvatar name={u.fullName} src={u.profileImage} size="sm" />
              <div className="text-left">
                <div className="text-sm font-medium">{u.fullName}</div>
                {u.role && <div className="text-xs text-[#6B7280] capitalize">{u.role}</div>}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
