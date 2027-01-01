# change9.ps1 - Live Support chat list + End Chat fix (frontend only, needs change8)
$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$dir = 'frontend/src/components/ai'
$widget = "$dir/AiAssistantWidget.tsx"
$sync = "$dir/useSupportSync.ts"

if (-not (Test-Path (Join-Path $root $widget))) { throw "Run this from the Code2 folder ($widget not found in $root)." }
$current = [IO.File]::ReadAllText((Join-Path $root $widget))
if (-not $current.Contains('supportChatUi')) { throw 'Run change8.ps1 first.' }
if ($current.Contains('supportChats')) { Write-Host 'change9 is already applied.' -ForegroundColor Yellow; return }

$files = @{}
$crlf = @{}
function Edit-Code([string]$file, [string]$old, [string]$new) {
    if (-not $files.ContainsKey($file)) {
        $text = [IO.File]::ReadAllText((Join-Path $root $file), [Text.Encoding]::UTF8)
        $crlf[$file] = $text.Contains("`r`n")
        $files[$file] = $text.Replace("`r`n", "`n")
    }
    $old = $old.Replace("`r`n", "`n")
    $new = $new.Replace("`r`n", "`n")
    $found = $files[$file].Split([string[]]@($old), [StringSplitOptions]::None).Count - 1
    if ($found -ne 1) { throw "Expected 1 match, found $found in $file. No files were changed. Code: $($old.Split("`n")[0])" }
    $files[$file] = $files[$file].Replace($old, $new)
}

# ========== Module 1: support chat list ==========
$listTsx = @'
import { useEffect, useState } from "react";
import { supportApiService } from "../../api/supportApiService";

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

export function SupportChatList({ email, activeId, refreshKey, search, onOpen }: {
  email?: string;
  activeId: number | null;
  refreshKey: string;
  search: string;
  onOpen: (chat: SupportChat) => void;
}) {
  const [chats, setChats] = useState<SupportChat[]>([]);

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
    setChats(merge([]));
    if (email) {
      void supportApiService.getConversations(email).then((res) => {
        if (cancelled) return;
        setChats(merge(res.conversations.map((c) => ({
          id: c.id,
          title: c.title || c.snippet || `Support chat #${c.id}`,
          updatedAt: c.updatedAt || c.createdAt,
          ended: c.status !== "open",
        }))));
      });
    }
    return () => { cancelled = true; };
  }, [email, refreshKey]);

  const shown = chats.filter((c) => c.title.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <div className="flex-1 overflow-y-auto px-2 py-1 space-y-1 custom-emerald-scrollbar">
      {shown.length === 0 && <div className="px-2 py-4 text-xs text-gray-400 text-center">No previous chats</div>}
      {shown.map((c) => (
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
'@

# ========== Module 2: an ended chat must not come back by itself ==========
Edit-Code $sync @'
import { useEffect } from "react";
'@ @'
import { useEffect } from "react";
import { isEndedChat } from "./supportChats";
'@
Edit-Code $sync "const toThreadMessage =" "export const toThreadMessage ="
Edit-Code $sync @'
        setTyping(!!res.adminTyping);
'@ @'
        if (!conversationId && res.conversationId && isEndedChat(email, res.conversationId)) return;
        setTyping(!!res.adminTyping);
'@

# ========== Module 3: End Chat + open an old chat ==========
Edit-Code $widget @'
import { useSupportSync } from "./useSupportSync";
'@ @'
import { toThreadMessage, useSupportSync } from "./useSupportSync";
import { SupportChatList, saveSupportChat, type SupportChat } from "./supportChats";
'@
Edit-Code $widget @'
  const startSupportChat = async () => {
'@ @'
  const endSupportChat = async () => {
    if (supportConversationId) {
      const first = messages.find((m) => m.role === "user")?.content || "";
      saveSupportChat(user?.email, supportConversationId, first, true);
    }
    setSupportTicketClosed(true);
    setSupportConversationId(null);
    setAttachedFile(null);
    setInput("");
    setMessages([]);
    await supportApiService.resetConversation(user?.email);
  };

  const openSupportChat = async (chat: SupportChat) => {
    setMessages([]);
    setSupportConversationId(chat.id);
    setSupportTicketClosed(!!chat.ended);
    const res = await supportApiService.getMessages(chat.id, user?.email);
    if (res.ok) {
      setMessages(res.messages.filter((m) => m.senderType !== "system").map(toThreadMessage));
    }
  };

  const startSupportChat = async () => {
'@
# AI and Live Support no longer share messages
Edit-Code $widget @'
    setMessages((prev) => [...prev, infoMsg]);
    if (initialPrompt) {
'@ @'
    setMessages([infoMsg]);
    if (initialPrompt) {
'@
Edit-Code $widget @'
    const infoMsg: ChatMessage = {
      role: "system",
      content: "Switched back to AmpraCore AI Assistant.",
      timestamp: formatCurrentTime(),
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, infoMsg]);
'@ @'
    setMessages([]);
    void startNewChat();
'@
Edit-Code $widget @'
        if (res.data?.conversation_id) {
'@ @'
        const chatId = res.data?.conversation_id || supportConversationId;
        if (chatId) saveSupportChat(user?.email, chatId, text || fileToSend?.name || "");
        if (res.data?.conversation_id) {
'@

# ========== Module 4: sidebar and closed-chat card ==========
Edit-Code $widget @'
              {supportMode && (
              <div className="bg-emerald-500/10
'@ @'
              {supportMode && !supportTicketClosed && (
              <div className="bg-emerald-500/10
'@
Edit-Code $widget @'
                  onClick={() => {
                    setSupportTicketClosed(false);
                    switchToAi();
                  }}
                  className="text-xs text-gray-500
'@ @'
                  onClick={() => void endSupportChat()}
                  className="text-xs text-gray-500
'@
Edit-Code $widget @'
              <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-1 custom-red-scrollbar">
                {sessionsLoading ? (
'@ @'
              {supportMode && (
                <SupportChatList
                  email={user?.email}
                  activeId={supportConversationId}
                  refreshKey={`${supportConversationId}-${supportTicketClosed}-${messages.length}`}
                  search={historySearch}
                  onOpen={(c) => void openSupportChat(c)}
                />
              )}
              <div className={`flex-1 overflow-y-auto px-2 pb-2 space-y-1 custom-red-scrollbar ${supportMode ? "hidden" : ""}`}>
                {sessionsLoading ? (
'@
Edit-Code $widget @'
<p className="text-sm text-gray-500 mb-2 font-medium">This support ticket has been closed.</p>
                  <button
                    onClick={() => {
                      setSupportTicketClosed(false);
                      switchToAi();
                    }}
'@ @'
<p className="text-sm text-gray-500 mb-2 font-medium">This chat has ended.</p>
                  <button type="button" onClick={switchToAi} className="mr-2 px-4 py-2 rounded-full text-sm font-medium text-gray-600 hover:bg-gray-100">
                    Back to AI
                  </button>
                  <button
                    onClick={() => void startSupportChat()}
'@

# ---------- All matches passed: back up, then write ----------
$backup = Join-Path $root ".patch-backup/change9-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
foreach ($file in $files.Keys) {
    $copy = Join-Path $backup $file
    New-Item -ItemType Directory -Force -Path (Split-Path $copy) | Out-Null
    Copy-Item (Join-Path $root $file) $copy
    $out = $files[$file]
    if ($crlf[$file]) { $out = $out.Replace("`n", "`r`n") }
    [IO.File]::WriteAllText((Join-Path $root $file), $out, $utf8)
    Write-Host "updated  $file" -ForegroundColor Green
}
[IO.File]::WriteAllText((Join-Path $root "$dir/supportChats.tsx"), $listTsx, $utf8)
Write-Host "created  $dir/supportChats.tsx" -ForegroundColor Green
Write-Host "change9 applied. Backup: $backup" -ForegroundColor Cyan