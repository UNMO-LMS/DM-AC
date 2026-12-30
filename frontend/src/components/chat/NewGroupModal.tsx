import React, { useEffect, useState } from "react";
import { Input, Modal } from "antd";
import { Check, Search } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { ChatAvatar } from "./ChatAvatar";
import type { ChatUser } from "../../types/chat.types";

const UserRow: React.FC<{ user: ChatUser; selected?: boolean; onClick: () => void }> = ({ user, selected, onClick }) => (
  <button
    type="button"
    aria-pressed={selected}
    onClick={onClick}
    className={`w-full flex items-center gap-3 px-3 py-2 rounded-[9px] text-left ${
      selected ? "bg-[var(--tc-primary-soft)]" : "hover:bg-[var(--tc-input)]"
    }`}
  >
    <ChatAvatar name={user.fullName} src={user.profileImage} size="sm" />
    <span className="flex-1 min-w-0">
      <span className="block truncate text-[length:var(--tc-text-title)] font-semibold">{user.fullName}</span>
      {user.role && <span className="block text-[length:var(--tc-text-small)] capitalize text-[var(--tc-muted)]">{user.role}</span>}
    </span>
    {selected && <Check className="w-3.5 h-3.5 text-[var(--tc-primary)]" />}
  </button>
);

export const NewGroupModal: React.FC<{ inline?: boolean }> = ({ inline }) => {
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
    <Modal
      open={newGroupOpen}
      title="New group"
      width={inline ? 340 : 440}
      okText="Create group"
      confirmLoading={saving}
      okButtonProps={{ disabled: !name.trim() || selected.length < 2 }}
      onOk={() => void handleCreate()}
      onCancel={() => setNewGroupOpen(false)}
      getContainer={inline ? false : undefined}
    >
      <div className="space-y-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Group name" />
        <Input
          allowClear
          prefix={<Search className="w-3.5 h-3.5" />}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Add participants..."
        />
        {selected.length > 0 && (
          <p className="m-0 text-[length:var(--tc-text-small)] text-[var(--tc-muted)]">
            {selected.length} selected{selected.length < 2 ? " (select at least 2 members)" : ""}
          </p>
        )}
        <div className="max-h-[40vh] overflow-y-auto">
          {users.map((u) => (
            <UserRow key={u.id} user={u} selected={selected.includes(u.id)} onClick={() => toggle(u.id)} />
          ))}
        </div>
      </div>
    </Modal>
  );
};

export const NewChatModal: React.FC<{ open: boolean; onClose: () => void; inline?: boolean }> = ({
  open,
  onClose,
  inline,
}) => {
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

  return (
    <Modal
      open={open}
      title="New conversation"
      width={inline ? 340 : 440}
      footer={null}
      onCancel={onClose}
      getContainer={inline ? false : undefined}
    >
      <Input
        autoFocus
        allowClear
        prefix={<Search className="w-3.5 h-3.5" />}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search people..."
      />
      <div className="mt-2 max-h-[45vh] overflow-y-auto">
        {users.map((u) => (
          <UserRow
            key={u.id}
            user={u}
            onClick={async () => {
              await startDirectChat(u.id);
              onClose();
            }}
          />
        ))}
      </div>
    </Modal>
  );
};
