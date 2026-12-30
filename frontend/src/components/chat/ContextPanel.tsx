import React, { useMemo, useState } from "react";
import { FileText } from "lucide-react";
import { useChat } from "../../contexts/ChatContext";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";

function prettyBytes(bytes: number | undefined): string {
  const b = Number(bytes || 0);
  if (!b) return "";
  const units = ["B", "KB", "MB", "GB"];
  let v = b;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  const dp = i === 0 ? 0 : 1;
  return `${v.toFixed(dp)} ${units[i]}`;
}

function inferSizeFromUrl(url: string): number | undefined {
  // We don't currently receive file sizes from the chat API.
  // Some URLs may include a "size" query param in the future.
  try {
    const u = new URL(url, window.location.origin);
    const s = u.searchParams.get("size");
    if (s) return Number(s) || undefined;
  } catch {
    /* ignore */
  }
  return undefined;
}

export const ContextPanel: React.FC = () => {
  const { activeConversation, participants, messages } = useChat();
  const [showAllMembers, setShowAllMembers] = useState(false);
  const [showAllFiles, setShowAllFiles] = useState(false);

  if (!activeConversation) return null;

  const members = useMemo(() => {
    const merged = [
      ...participants,
      ...activeConversation.otherParticipants.filter((o) => !participants.some((p) => p.userId === o.userId)),
    ];
    // Deduplicate
    const seen = new Set<number>();
    return merged.filter((m) => {
      if (seen.has(m.userId)) return false;
      seen.add(m.userId);
      return true;
    });
  }, [participants, activeConversation]);

  const onlineCount = useMemo(() => {
    // Current user + others who are active
    const active = participants.filter((p) => {
      if (!p.lastSeenAt) return false;
      const diff = Date.now() - new Date(p.lastSeenAt).getTime();
      return diff < 120_000;
    }).length;
    return active;
  }, [participants]);

  const files = useMemo(() => {
    const arr: { id: string; name: string; url: string; sizeLabel: string }[] = [];
    for (const m of messages) {
      if (m.attachments) {
        for (const a of m.attachments) {
          arr.push({
            id: `${m.id}-${a.fileName}`,
            name: a.fileName || "attachment",
            url: a.url || "",
            sizeLabel: prettyBytes(inferSizeFromUrl(a.url || "")) || "—",
          });
        }
      }
    }
    return arr;
  }, [messages]);

  const displayedMembers = showAllMembers ? members : members.slice(0, 6);
  const displayedFiles = showAllFiles ? files : files.slice(0, 3);

  return (
    <div className="w-[300px] shrink-0 bg-white border-l border-[#EEEEEF] p-4 space-y-6 overflow-y-auto h-full">
      <div className="rounded-2xl border border-[#EEEEEF] p-4">
        <div className="flex items-center justify-between mb-3">
          <p className="font-semibold text-[#1A1A1A]">Members ({members.length})</p>
          {activeConversation.type === "group" && (
            <p className="text-[length:var(--tc-text-body)] text-[#6B7280]">{onlineCount} online</p>
          )}
        </div>
        <div className="space-y-3">
          {displayedMembers.map((m) => (
            <div key={m.userId} className="flex items-center gap-3">
              <EmployeeAvatar avatarUrl={m.profileImage} name={m.fullName} size="sm" className="ring-0" />
              <div className="min-w-0">
                <p className="text-[length:var(--tc-text-title)] font-medium text-[#1A1A1A] truncate">{m.fullName}</p>
                <p className="text-[length:var(--tc-text-body)] text-[#6B7280] truncate">{m.role || ""}</p>
              </div>
            </div>
          ))}
        </div>
        {members.length > 6 && (
          <button
            type="button"
            onClick={() => setShowAllMembers(!showAllMembers)}
            className="text-[length:var(--tc-text-title)] text-[#A00000] font-semibold mt-3 hover:underline"
          >
            {showAllMembers ? "Show Less" : "View All"}
          </button>
        )}
      </div>

      <div className="rounded-2xl border border-[#EEEEEF] p-4">
        <p className="font-semibold text-[#1A1A1A] mb-3">Documents</p>
        {files.length === 0 ? (
          <div className="text-[length:var(--tc-text-title)] text-[#9CA3AF]">No shared files yet</div>
        ) : (
          <div className="space-y-2">
            {displayedFiles.map((f) => (
              <a
                key={f.id}
                href={f.url.startsWith("/") ? f.url : `/${f.url}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-3 p-2 bg-[#F7F7F8] rounded-[12px] hover:bg-[#FCEAEA] transition-colors"
              >
                <FileText size={18} className="text-gray-400" />
                <div className="min-w-0">
                  <p className="text-[length:var(--tc-text-title)] font-medium text-[#1A1A1A] truncate">{f.name}</p>
                  <p className="text-[length:var(--tc-text-body)] text-[#6B7280]">{f.sizeLabel}</p>
                </div>
              </a>
            ))}
          </div>
        )}
        {files.length > 3 && (
          <button
            type="button"
            onClick={() => setShowAllFiles(!showAllFiles)}
            className="text-[length:var(--tc-text-title)] text-[#A00000] font-semibold mt-3 hover:underline"
          >
            {showAllFiles ? "Show Less" : "View All"}
          </button>
        )}
      </div>
    </div>
  );
};
