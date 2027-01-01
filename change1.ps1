# change1.ps1 - Support chat: admin replies now show in the MRP app (frontend only)
$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$utf8 = New-Object System.Text.UTF8Encoding($false)

if (-not (Test-Path (Join-Path $root 'frontend/src'))) { throw "Run this from the Code2 folder (frontend/src not found in $root)." }

$files = @{}
$crlf = @{}
$done = Join-Path $root 'frontend/src/components/ai/useSupportSync.ts'
if (Test-Path $done) { Write-Host 'change1 is already applied. Nothing to do.' -ForegroundColor Yellow; return }

function Edit-Code([string]$file, [string]$old, [string]$new) {
    if (-not $files.ContainsKey($file)) {
        $text = [IO.File]::ReadAllText((Join-Path $root $file), [Text.Encoding]::UTF8)
        $crlf[$file] = $text.Contains("`r`n")
        $files[$file] = $text.Replace("`r`n", "`n")
    }
    $old = $old.Replace("`r`n", "`n")
    $new = $new.Replace("`r`n", "`n")
    $at = $files[$file].IndexOf($old, [StringComparison]::Ordinal)
    if ($at -lt 0) { throw "Expected code not found in $file. No files were changed. Missing: $($old.Split("`n")[0])" }
    $files[$file] = $files[$file].Remove($at, $old.Length).Insert($at, $new)
}

# Edit 1
Edit-Code 'frontend/src/components/ai/AiAssistantWidget.tsx' (@'
import { io, Socket } from "socket.io-client";
'@ + "`n") ''

# Edit 2
Edit-Code 'frontend/src/components/ai/AiAssistantWidget.tsx' (@'
import { supportApiService } from "../../api/supportApiService";
'@ + "`n") (@'
import { supportApiService } from "../../api/supportApiService";
import { useSupportSync } from "./useSupportSync";
'@ + "`n")

# Edit 3
Edit-Code 'frontend/src/components/ai/AiAssistantWidget.tsx' (@'
  const [, setKnownSupportMessageIds] = useState<Set<number>>(() => new Set());
'@ + "`n") ''

# Edit 4
Edit-Code 'frontend/src/components/ai/AiAssistantWidget.tsx' (@'
  const socketRef = useRef<Socket | null>(null);
'@ + "`n") ''

# Edit 5
Edit-Code 'frontend/src/components/ai/AiAssistantWidget.tsx' (@'
  // Real-time Support System Integration (Socket.io)
  useEffect(() => {
    if (!open || (!supportMode && !supportConversationId)) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      return;
    }

    if (!socketRef.current && supportConversationId) {
      // Connect directly to the proxy path which will forward to support-system backend
      const socket = io("/", {
        path: "/api/support-system/socket.io", // Requires proxy to forward this path properly or we can connect directly to backend. 
      }); 
      socketRef.current = socket;

      socket.on("connect", () => {
        socket.emit("join_conversation", supportConversationId);
      });

      socket.on("new_message", (m: any) => {
        if (m.senderType !== "user" && m.senderType !== "system") {
          setKnownSupportMessageIds((prev) => {
            if (prev.has(m.id)) return prev;
            const next = new Set(prev);
            next.add(m.id);
            const newMsg: ChatMessage = {
              id: `support-${m.id}`,
              role: "support",
              senderName: m.senderName || "Support Specialist",
              content: m.message || m.body || "",
              timestamp: m.createdAt
                ? new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                : formatCurrentTime(),
              createdAt: m.createdAt || new Date().toISOString(),
              fileUrl: m.fileUrl
                ? (m.fileUrl.startsWith("http") ? m.fileUrl : `/api/support-system${m.fileUrl.startsWith("/") ? "" : "/"}${m.fileUrl}`)
                : m.attachmentPath
                ? (m.attachmentPath.startsWith("http") ? m.attachmentPath : `/api/support-system${m.attachmentPath.startsWith("/") ? "" : "/"}${m.attachmentPath}`)
                : null,
              fileName: m.fileName || m.attachmentName || null,
            };
            setMessages((prevMsgs) => [...prevMsgs, newMsg]);
            return next;
          });
        }
      });

      socket.on("conversation_closed", () => {
        setSupportTicketClosed(true);
      });
    }

    return () => {
      // Cleanup on unmount handled by outer block
    };
  }, [open, supportMode, supportConversationId]);

'@ + "`n") (@'
  useSupportSync({
    active: open && supportMode && !supportTicketClosed,
    conversationId: supportConversationId,
    email: user?.email,
    setConversationId: setSupportConversationId,
    setMessages,
    setClosed: setSupportTicketClosed,
  });

'@ + "`n")

# Edit 6
Edit-Code 'frontend/src/components/ai/AiAssistantWidget.tsx' (@'
    setSupportTicketClosed(false);
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
'@ + "`n") (@'
    setSupportTicketClosed(false);
'@ + "`n")

# Edit 7
Edit-Code 'frontend/src/components/ai/AiAssistantWidget.tsx' @'
    setSupportConversationId(null);
    localStorage.removeItem(SESSION_KEY);
'@ @'
    setSupportConversationId(null);
    setSupportTicketClosed(false);
    localStorage.removeItem(SESSION_KEY);
'@

# Edit 8
Edit-Code 'frontend/src/pages/support/SupportPage.tsx' (@'
import { supportApiService } from "../../api/supportApiService";
'@ + "`n") (@'
import { supportApiService } from "../../api/supportApiService";
import { TicketThread } from "../../components/support/TicketThread";
'@ + "`n")

# Edit 9
Edit-Code 'frontend/src/pages/support/SupportPage.tsx' (@'
  const [view, setView] = useState<View>("new");
'@ + "`n") (@'
  const [view, setView] = useState<View>("new");
  const [openTicket, setOpenTicket] = useState<number | null>(null);
'@ + "`n")

# Edit 10
Edit-Code 'frontend/src/pages/support/SupportPage.tsx' (@'
                            Last updated {new Date(ticket.updatedAt).toLocaleDateString()}, ticket #{ticket.id}
                          </p>
'@ + "`n") (@'
                            Last updated {new Date(ticket.updatedAt).toLocaleDateString()}, ticket #{ticket.id}
                          </p>
                          <Button size="small" className="!mt-2" onClick={() => setOpenTicket(openTicket === ticket.id ? null : ticket.id)}>
                            {openTicket === ticket.id ? "Hide conversation" : "View conversation"}
                          </Button>
                          {openTicket === ticket.id && <TicketThread ticketId={ticket.id} />}
'@ + "`n")

# New files
$newFiles = @{}
$newFiles['frontend/src/components/ai/useSupportSync.ts'] = @'
import { useEffect } from "react";
import type { Dispatch, SetStateAction } from "react";
import { supportApiService } from "../../api/supportApiService";
import type { SupportMessageItem } from "../../api/supportApiService";

const POLL_MS = 4000;

export const supportFileUrl = (path?: string | null) =>
  !path ? null : path.startsWith("http") ? path : `/api/support-system${path.startsWith("/") ? "" : "/"}${path}`;

interface ThreadMessage {
  id?: string | number;
  role: "user" | "assistant" | "support" | "system";
  senderName?: string;
  content: string;
  timestamp: string;
  createdAt?: string;
  fileUrl?: string | null;
  fileName?: string | null;
}

const toThreadMessage = (m: SupportMessageItem): ThreadMessage => ({
  id: `support-${m.id}`,
  role: m.senderType === "user" ? "user" : "support",
  senderName: m.senderType === "user" ? undefined : m.senderName || "Support Specialist",
  content: m.message || m.body || "",
  timestamp: new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
  createdAt: m.createdAt,
  fileUrl: supportFileUrl(m.fileUrl),
  fileName: m.fileName || null,
});

interface Options<T> {
  active: boolean;
  conversationId: number | null;
  email?: string;
  setConversationId: (id: number) => void;
  setMessages: Dispatch<SetStateAction<T[]>>;
  setClosed: (closed: boolean) => void;
}

/** Admin replies are fetched over REST, so they arrive even without a WebSocket. */
export function useSupportSync<T extends ThreadMessage>({
  active,
  conversationId,
  email,
  setConversationId,
  setMessages,
  setClosed,
}: Options<T>) {
  useEffect(() => {
    if (!active || (!conversationId && !email)) return;
    let cancelled = false;
    let busy = false;

    const sync = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const res = await supportApiService.getMessages(conversationId, email);
        if (cancelled || !res.ok) return;
        if (!conversationId && res.conversationId) setConversationId(res.conversationId);

        setMessages((prev) => {
          const known = new Set(prev.map((m) => m.id));
          // Empty thread (panel reopened): restore everything. Otherwise only add team replies.
          const restore = !prev.some((m) => m.role === "user");
          const fresh = res.messages.filter(
            (m) =>
              m.senderType !== "system" &&
              (restore || m.senderType !== "user") &&
              !known.has(`support-${m.id}`),
          );
          return fresh.length ? [...prev, ...fresh.map((m) => toThreadMessage(m) as T)] : prev;
        });

        if (email && conversationId) {
          const list = await supportApiService.getConversations(email);
          const ticket = list.conversations.find((c) => c.id === conversationId);
          if (!cancelled && ticket?.status === "closed") setClosed(true);
        }
      } finally {
        busy = false;
      }
    };

    void sync();
    const timer = window.setInterval(sync, POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [active, conversationId, email, setConversationId, setMessages, setClosed]);
}

'@
$newFiles['frontend/src/components/support/TicketThread.tsx'] = @'
import React, { useEffect, useState } from "react";
import { supportApiService } from "../../api/supportApiService";
import type { SupportMessageItem } from "../../api/supportApiService";
import { supportFileUrl } from "../ai/useSupportSync";

export const TicketThread: React.FC<{ ticketId: number }> = ({ ticketId }) => {
  const [messages, setMessages] = useState<SupportMessageItem[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (document.hidden) return;
      const res = await supportApiService.getMessages(ticketId);
      if (cancelled) return;
      setFailed(!res.ok);
      if (res.ok) setMessages(res.messages);
    };
    void load();
    const timer = window.setInterval(load, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [ticketId]);

  if (!messages) {
    return (
      <p className="mt-2 text-[11px] text-[var(--sp-secondary)]">
        {failed ? "Could not load the conversation. Retrying..." : "Loading conversation..."}
      </p>
    );
  }

  return (
    <div className="mt-2 max-h-72 space-y-2 overflow-y-auto border-t border-[var(--sp-divider)] pt-2">
      {messages.map((m) => (
        <div key={m.id} className="rounded-md border border-[var(--sp-border)] p-2">
          <p className="text-[10px] font-semibold text-[var(--sp-secondary)]">
            {m.senderType === "user" ? "You" : "Support Team"} - {new Date(m.createdAt).toLocaleString()}
          </p>
          <p className="whitespace-pre-wrap break-words text-[11px] text-[var(--sp-text)]">{m.message || m.body}</p>
          {m.fileUrl && (
            <a className="text-[11px] underline" href={supportFileUrl(m.fileUrl) ?? undefined} target="_blank" rel="noreferrer">
              {m.fileName || "Attachment"}
            </a>
          )}
        </div>
      ))}
    </div>
  );
};

'@

# All edits matched: back up, then write
$backup = Join-Path $root ".patch-backup/change1-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
foreach ($file in @($files.Keys)) {
    $target = Join-Path $backup $file
    New-Item -ItemType Directory -Force -Path (Split-Path $target) | Out-Null
    Copy-Item (Join-Path $root $file) $target
    $text = $files[$file]
    if ($crlf[$file]) { $text = $text.Replace("`n", "`r`n") }
    [IO.File]::WriteAllText((Join-Path $root $file), $text, $utf8)
    Write-Host "Updated $file" -ForegroundColor Green
}
foreach ($file in @($newFiles.Keys)) {
    $path = Join-Path $root $file
    New-Item -ItemType Directory -Force -Path (Split-Path $path) | Out-Null
    [IO.File]::WriteAllText($path, $newFiles[$file], $utf8)
    Write-Host "Created $file" -ForegroundColor Green
}
Write-Host "Done. Backup: $backup" -ForegroundColor Cyan