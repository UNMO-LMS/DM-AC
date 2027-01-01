# change1.ps1 - shimmer + progress bar while a chat opens (frontend only, run after your last change)
$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$dir = 'frontend/src/components/ai'
$widget = "$dir/AiAssistantWidget.tsx"
$history = 'frontend/src/pages/ai/AiChatHistoryPage.tsx'

if (-not (Test-Path (Join-Path $root $widget))) { throw "Run this from the Code2 folder ($widget not found in $root)." }
$current = [IO.File]::ReadAllText((Join-Path $root $widget))
if ($current.Contains('openSkeleton')) { Write-Host 'This change is already applied.' -ForegroundColor Yellow; return }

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

# ========== Module 1: skeleton component and styles (new files) ==========
$tsx = @'
import "./openSkeleton.css";

export type Opening = "" | "welcome" | "chat" | "support";

export function ProgressBar({ support }: { support?: boolean }) {
  return <div className={`os-bar ${support ? "os-support" : ""}`} aria-hidden />;
}

/** Placeholder shaped like the screen that is about to open. */
export function ChatSkeleton({ kind }: { kind: Exclude<Opening, ""> }) {
  return (
    <div className={`os-panel os-${kind}`} role="status" aria-label="Opening chat">
      <ProgressBar support={kind === "support"} />
      {kind === "welcome" ? (
        <div className="os-welcome">
          <i className="os-block os-badge" />
          <i className="os-block os-title" />
          <i className="os-block os-title os-short" />
          <i className="os-block os-line" />
          <i className="os-block os-box" />
          <div className="os-cards">
            <i className="os-block" /><i className="os-block" /><i className="os-block" />
          </div>
        </div>
      ) : (
        <div className="os-thread">
          <i className="os-block os-mine" />
          <i className="os-block os-reply" />
          <i className="os-block os-mine os-short" />
          <i className="os-block os-reply os-short" />
        </div>
      )}
    </div>
  );
}

export function ListSkeleton() {
  return (
    <div className="os-list" role="status" aria-label="Loading chats">
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="os-row">
          <i className="os-block os-dot" />
          <span><i className="os-block" /><i className="os-block os-short" /></span>
        </div>
      ))}
    </div>
  );
}
'@

$css = @'
.os-panel { position: absolute; inset: 0; z-index: 5; overflow: hidden; --os-base: rgba(139,0,0,.09); --os-shine: rgba(255,255,255,.75); background: #f8f3ec; }
.os-panel.os-welcome { --os-base: rgba(139,92,246,.16); --os-shine: rgba(192,132,252,.35); background: #05000f; }
.os-panel.os-support { --os-base: rgba(5,150,105,.12); background: #ecfdf5; }
.os-bar { position: relative; height: 3px; flex-shrink: 0; overflow: hidden; background: rgba(139,0,0,.14); }
.os-bar::after { content: ""; position: absolute; top: 0; bottom: 0; left: 0; width: 40%;
  background: linear-gradient(90deg, #8b0000, #a855f7); animation: os-run 1s ease-in-out infinite; }
.os-bar.os-support { background: rgba(5,150,105,.16); }
.os-bar.os-support::after { background: linear-gradient(90deg, #047857, #14b8a6); }
.os-block { position: relative; display: block; overflow: hidden; border-radius: 8px; background: var(--os-base, rgba(139,0,0,.09)); }
.os-block::after { content: ""; position: absolute; inset: 0; transform: translateX(-100%);
  background: linear-gradient(90deg, transparent, var(--os-shine, rgba(255,255,255,.85)), transparent); animation: os-shine 1.2s linear infinite; }
.os-panel > .os-welcome { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 24px 18px; }
.os-badge { width: 80px; height: 20px; border-radius: 999px; }
.os-title { width: 70%; height: 22px; }
.os-title.os-short { width: 52%; }
.os-line { width: 82%; height: 11px; }
.os-box { width: 100%; max-width: 340px; height: 88px; margin-top: 22px; border-radius: 14px; }
.os-cards { display: flex; gap: 10px; width: 100%; max-width: 340px; margin-top: 74px; }
.os-cards .os-block { flex: 1; height: 76px; }
.os-thread { display: flex; flex-direction: column; gap: 14px; padding: 18px 14px; }
.os-mine { align-self: flex-end; width: 52%; height: 42px; border-radius: 18px 4px 18px 18px; }
.os-reply { align-self: flex-start; width: 78%; height: 96px; border-radius: 4px 18px 18px 18px; }
.os-mine.os-short { width: 38%; }
.os-reply.os-short { width: 62%; height: 64px; }
.os-list { display: flex; flex-direction: column; gap: 12px; padding: 8px; }
.os-row { display: flex; align-items: center; gap: 8px; }
.os-row > span { flex: 1; display: flex; flex-direction: column; gap: 5px; }
.os-row > span .os-block { height: 9px; width: 85%; }
.os-row > span .os-block.os-short { width: 40%; }
.os-dot { width: 28px; height: 28px; flex-shrink: 0; border-radius: 50%; }
@keyframes os-run { from { transform: translateX(-100%); } to { transform: translateX(250%); } }
@keyframes os-shine { to { transform: translateX(100%); } }
@media (prefers-reduced-motion: reduce) { .os-block::after { display: none; } .os-bar::after { animation: none; width: 100%; opacity: .6; } }
'@

# ========== Module 2: widget - imports and state ==========
Edit-Code $widget @'
import { AiWelcome, SelectionMenu, TypedReply } from "./aiShowcase";
'@ @'
import { AiWelcome, SelectionMenu, TypedReply } from "./aiShowcase";
import { ChatSkeleton, ListSkeleton, ProgressBar, type Opening } from "./openSkeleton";
'@
Edit-Code $widget @'
const TYPING_INDICATOR_MIN_MS = 650;
'@ @'
const TYPING_INDICATOR_MIN_MS = 650;
/** Short shimmer on New Chat, so the click is answered at once without a flicker. */
const NEW_CHAT_SHIMMER_MS = 400;
'@
Edit-Code $widget @'
  const [sessionReady, setSessionReady] = useState(false);
'@ @'
  const [sessionReady, setSessionReady] = useState(false);
  /** Which placeholder is on screen. The ref ignores results from an older click. */
  const [opening, setOpening] = useState<Opening>("");
  const openSeqRef = useRef(0);
  const beginOpening = (kind: Opening) => {
    setOpening(kind);
    return ++openSeqRef.current;
  };
'@

# ========== Module 3: widget - open panel, New Chat, old chats, support ==========
Edit-Code $widget @'
    void refreshRecentSessions();
    setActiveSessionId("");
'@ @'
    void refreshRecentSessions();
    openSeqRef.current++;
    setOpening("");
    setActiveSessionId("");
'@
Edit-Code $widget @'
  const startNewChat = async () => {
    setActiveSessionId("");
'@ @'
  const startNewChat = async () => {
    const seq = beginOpening("welcome");
    window.setTimeout(() => {
      if (seq === openSeqRef.current) setOpening("");
    }, NEW_CHAT_SHIMMER_MS);
    setActiveSessionId("");
'@
Edit-Code $widget @'
    if (!isValidAiSessionId(sessionId)) return;
    setActiveSessionId(sessionId);
    localStorage.setItem(SESSION_KEY, sessionId);
    const result = await aiService.getSession(sessionId);
    if (result) {
'@ @'
    if (!isValidAiSessionId(sessionId)) return;
    const seq = beginOpening("chat");
    setActiveSessionId(sessionId);
    localStorage.setItem(SESSION_KEY, sessionId);
    const result = await aiService.getSession(sessionId).catch(() => null);
    if (seq !== openSeqRef.current) return;
    setOpening("");
    if (result) {
'@
Edit-Code $widget @'
    setSupportMode(true);
    const infoMsg: ChatMessage = {
'@ @'
    beginOpening("");
    setSupportMode(true);
    const infoMsg: ChatMessage = {
'@
Edit-Code $widget @'
    setSupportTicketClosed(!!chat.ended);
    const res = await supportApiService.getMessages(chat.id, user?.email);
    if (res.ok) {
'@ @'
    setSupportTicketClosed(!!chat.ended);
    const seq = beginOpening("support");
    const res = await supportApiService.getMessages(chat.id, user?.email).catch(() => null);
    if (seq !== openSeqRef.current) return;
    setOpening("");
    if (res?.ok) {
'@
Edit-Code $widget @'
  const startSupportChat = async () => {
    const ok = await supportApiService.resetConversation(user?.email);
'@ @'
  const startSupportChat = async () => {
    const seq = beginOpening("support");
    const ok = await supportApiService.resetConversation(user?.email).catch(() => false);
    if (seq !== openSeqRef.current) return;
    setOpening("");
'@
Edit-Code $widget @'
    if ((!text && !attachedFile) || sending || uploadingAttachment) return;
'@ @'
    if ((!text && !attachedFile) || sending || uploadingAttachment) return;
    setOpening("");
'@
Edit-Code $widget @'
  const send = () => {
    void sendMessage(input);
'@ @'
  const send = () => {
    if (opening === "chat" || opening === "support") return;
    void sendMessage(input);
'@

# ========== Module 4: widget - screen ==========
Edit-Code $widget @'
            {/* Messages Scroll Container */}
            <div
              ref={scrollRef}
'@ @'
            {/* Messages Scroll Container */}
            <div className="relative flex-1 min-h-0 flex flex-col">
            {opening && <ChatSkeleton kind={opening} />}
            <div
              ref={scrollRef}
'@
Edit-Code $widget @'
            </div>

            {/* Bottom Figma Composer with Auto-Expanding Textarea */}
'@ @'
            </div>
            </div>

            {/* Bottom Figma Composer with Auto-Expanding Textarea */}
'@
Edit-Code $widget @'
              {messages.length === 0 && !supportMode && (
'@ @'
              {messages.length === 0 && !supportMode && !opening && (
'@

# ========== Module 5: sidebar (keep the old list while it refreshes) ==========
Edit-Code $widget @'
              {selectMode && (
                <div className="px-3.5 pb-2 flex items-center gap-2">
'@ @'
              {sessionsLoading && !supportMode && <ProgressBar />}

              {selectMode && (
                <div className="px-3.5 pb-2 flex items-center gap-2">
'@
$loading = @'
                {sessionsLoading ? (
                  <div className="flex items-center justify-center py-6 text-gray-400 gap-1.5 text-xs">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Loading#DOTS#
                  </div>
'@
Edit-Code $widget ($loading.Replace('#DOTS#', [string][char]0x2026)) @'
                {sessionsLoading && recentSessions.length === 0 ? (
                  <ListSkeleton />
'@

# ========== Module 6: history page (New chat opens without waiting for the server) ==========
Edit-Code $history @'
  const startNew = async () => {
    const created = await aiService.createSession();
    if (created?.id) {
      localStorage.setItem("ai_active_session_id_v2", created.id);
      localStorage.setItem("ai_open_widget_v1", "1");
      navigate("/dashboard");
    }
  };
'@ @'
  // The widget creates the session with the first message, so there is nothing to wait for here
  const startNew = async () => {
    localStorage.removeItem("ai_active_session_id_v2");
    localStorage.setItem("ai_open_widget_v1", "1");
    navigate("/dashboard");
  };
'@

# ---------- All matches passed: write ----------
[IO.File]::WriteAllText((Join-Path $root "$dir/openSkeleton.tsx"), $tsx, $utf8)
[IO.File]::WriteAllText((Join-Path $root "$dir/openSkeleton.css"), $css, $utf8)
Write-Host "created  $dir/openSkeleton.tsx, openSkeleton.css" -ForegroundColor Green
foreach ($file in $files.Keys) {
    $out = $files[$file]
    if ($crlf[$file]) { $out = $out.Replace("`n", "`r`n") }
    [IO.File]::WriteAllText((Join-Path $root $file), $out, $utf8)
    Write-Host "updated  $file" -ForegroundColor Green
}
Write-Host 'Done. Refresh the browser.' -ForegroundColor Cyan