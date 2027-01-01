# change1.ps1 - AI / Live Support switch, support suggestion chips, "Ask AI" button (frontend only)
$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$dir = 'frontend/src/components/ai'
$widget = "$dir/AiAssistantWidget.tsx"
$rows = "$dir/supportChatUi.tsx"

if (-not (Test-Path (Join-Path $root $widget))) { throw "Run this from the Code2 folder ($widget not found in $root)." }
$current = [IO.File]::ReadAllText((Join-Path $root $widget))
if (-not $current.Contains('supportChats')) { throw 'Earlier Live Support changes are missing. Pull the latest code first.' }
if ($current.Contains('supportSwitch')) { Write-Host 'This change is already applied.' -ForegroundColor Yellow; return }

$files = @{}
$crlf = @{}
function Open-Code([string]$file) {
    if (-not $files.ContainsKey($file)) {
        $text = [IO.File]::ReadAllText((Join-Path $root $file), [Text.Encoding]::UTF8)
        $crlf[$file] = $text.Contains("`r`n")
        $files[$file] = $text.Replace("`r`n", "`n")
    }
}
function Count-Code([string]$text, [string]$part) {
    return $text.Split([string[]]@($part), [StringSplitOptions]::None).Count - 1
}
function Edit-Code([string]$file, [string]$old, [string]$new) {
    Open-Code $file
    $old = $old.Replace("`r`n", "`n")
    $new = $new.Replace("`r`n", "`n")
    $found = Count-Code $files[$file] $old
    if ($found -ne 1) { throw "Expected 1 match, found $found in $file. No files were changed. Code: $($old.Split("`n")[0])" }
    $files[$file] = $files[$file].Replace($old, $new)
}
# Replaces everything from $start up to (not including) $end
function Edit-Range([string]$file, [string]$start, [string]$end, [string]$new) {
    Open-Code $file
    $text = $files[$file]
    $start = $start.Replace("`r`n", "`n")
    $end = $end.Replace("`r`n", "`n")
    if ((Count-Code $text $start) -ne 1) { throw "Start anchor not unique in $file. No files were changed." }
    $a = $text.IndexOf($start, [StringComparison]::Ordinal)
    $b = $text.IndexOf($end, $a, [StringComparison]::Ordinal)
    if ($b -lt 0) { throw "End anchor not found in $file. No files were changed." }
    $files[$file] = $text.Substring(0, $a) + $new.Replace("`r`n", "`n") + "`n`n" + $text.Substring($b)
}

# ========== Module 1: switch, suggestion chips, Ask AI button ==========
$switchTsx = @'
import { Headphones, Sparkles } from "lucide-react";
import "./supportSwitch.css";

export function ModeSwitch({ support, disabled, onChange }: {
  support: boolean;
  disabled?: boolean;
  onChange: (support: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={support}
      aria-label="Live Support"
      title={support ? "Switch to AI Assistant" : "Switch to Live Support"}
      disabled={disabled}
      onClick={() => onChange(!support)}
      className={`ms-track ${support ? "ms-on" : ""}`}
    >
      <span className="ms-knob" aria-hidden />
      <span className="ms-option ms-ai"><i className="ms-led" />AI</span>
      <span className="ms-option ms-live"><i className="ms-led" />Support</span>
    </button>
  );
}

const SUGGESTIONS = [
  "I need help with a job or work order",
  "Inventory quantity looks wrong",
  "I cannot find a sales order",
  "I am getting an error on this screen",
];

export function SupportSuggestions({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="ms-chips" role="group" aria-label="Suggested questions">
      {SUGGESTIONS.map((text) => (
        <button key={text} type="button" className="ms-chip" onClick={() => onPick(text)}>
          <Headphones className="w-3 h-3 shrink-0" />
          {text}
        </button>
      ))}
    </div>
  );
}

export function AskAiButton({ onClick }: { onClick: () => void }) {
  return (
    <div className="sc-row flex justify-end">
      <button type="button" className="ms-ask" onClick={onClick}>
        <Sparkles className="w-3.5 h-3.5 shrink-0" />
        Ask AI Assistant
      </button>
    </div>
  );
}
'@

$switchCss = @'
.ms-track { position: relative; display: grid; grid-template-columns: 48px 76px; flex-shrink: 0; padding: 3px;
  border-radius: 999px; background: rgba(0,0,0,.28); border: 1px solid rgba(255,255,255,.18);
  box-shadow: inset 0 0 6px rgba(0,0,0,.45); user-select: none; }
.ms-track:disabled { opacity: .55; cursor: not-allowed; }
.ms-track:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.ms-knob { position: absolute; top: 3px; left: 3px; width: 48px; height: 24px; border-radius: 999px;
  background: linear-gradient(#fff, #e5e7eb); box-shadow: 0 2px 5px rgba(0,0,0,.35);
  transition: transform .25s cubic-bezier(.22,1,.36,1), width .25s cubic-bezier(.22,1,.36,1); }
.ms-on .ms-knob { width: 76px; transform: translateX(48px); }
.ms-option { position: relative; display: flex; align-items: center; justify-content: center; gap: 5px; height: 24px;
  font-size: 11px; font-weight: 700; color: rgba(255,255,255,.85); transition: color .2s; }
.ms-led { width: 7px; height: 7px; border-radius: 50%; background: rgba(160,160,160,.7); transition: background .2s, box-shadow .2s; }
.ms-track:not(.ms-on) .ms-ai { color: #8b0000; }
.ms-track:not(.ms-on) .ms-ai .ms-led { background: #ff4d4d; box-shadow: 0 0 6px #ff4330; }
.ms-on .ms-live { color: #065f46; }
.ms-on .ms-live .ms-led { background: #4ade80; box-shadow: 0 0 6px #16a34a; }
.ms-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.ms-chip { display: inline-flex; align-items: center; gap: 5px; padding: 5px 10px; border-radius: 999px; background: #fff;
  border: 1px solid #a7f3d0; color: #065f46; font-size: 11px; font-weight: 600; text-align: left;
  transition: background .15s, transform .15s; animation: ms-in .3s cubic-bezier(.22,1,.36,1) backwards; }
.ms-chip:nth-child(2) { animation-delay: .05s; }
.ms-chip:nth-child(3) { animation-delay: .1s; }
.ms-chip:nth-child(4) { animation-delay: .15s; }
.ms-chip:hover { background: #ecfdf5; transform: translateY(-1px); }
.ms-ask { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px; color: #fff;
  background: #8b0000; font-size: 11px; font-weight: 700; box-shadow: 0 4px 12px -4px rgba(139,0,0,.55);
  transition: transform .15s, background .15s; }
.ms-ask:hover { background: #700000; transform: translateY(-1px); }
@keyframes ms-in { from { opacity: 0; transform: translateY(8px) scale(.96); } }
@media (prefers-reduced-motion: reduce) {
  .ms-knob, .ms-chip, .ms-ask { transition: none; animation: none; }
}
'@

# ========== Module 2: widget logic ==========
Edit-Code $widget @'
import { EmojiPicker, FileThumb, SupportTyping, withDayDividers } from "./supportChatUi";
'@ @'
import { EmojiPicker, FileThumb, SupportTyping, withDayDividers } from "./supportChatUi";
import { AskAiButton, ModeSwitch, SupportSuggestions } from "./supportSwitch";
'@

Edit-Code $widget @'
  // Attachment state for Live Support chat
'@ @'
  /** Support question waiting to be sent to the AI once the panel has switched over. */
  const [pendingAiQuestion, setPendingAiQuestion] = useState("");

  // Attachment state for Live Support chat
'@

# forceAi: a question sent through "Ask AI" must not bounce back to support
Edit-Code $widget @'
  const sendMessage = async (rawText: string) => {
'@ @'
  const sendMessage = async (rawText: string, forceAi = false) => {
'@
Edit-Code $widget @'
    const isHandoff = !supportMode && (
'@ @'
    const isHandoff = !forceAi && !supportMode && (
'@

Edit-Code $widget @'
  const send = () => {
    void sendMessage(input);
  };
'@ @'
  useEffect(() => {
    if (!pendingAiQuestion || supportMode || !sessionReady) return;
    setPendingAiQuestion("");
    void sendMessage(pendingAiQuestion, true);
  }, [pendingAiQuestion, supportMode, sessionReady]);

  const send = () => {
    void sendMessage(input);
  };
'@

Edit-Code $widget @'
  const composerBusy = sending || uploadingAttachment;
'@ @'
  const composerBusy = sending || uploadingAttachment;
  const lastSupportQuestion = supportMode
    ? ([...messages].reverse().find((m) => m.role === "user")?.content || "")
        .split("\n")
        .filter((line) => !line.startsWith("\u{1F4CE}"))
        .join("\n")
        .trim()
    : "";
  const askAi = (question: string) => {
    setSupportTicketClosed(false);
    setPendingAiQuestion(question);
    switchToAi();
  };
'@

# ========== Module 3: header switch ==========
Edit-Range $widget @'
                {supportMode ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSupportTicketClosed(false);
'@ @'
                {!sidebarOpen && (
'@ @'
                <ModeSwitch
                  support={supportMode}
                  disabled={composerBusy}
                  onChange={(toSupport) => {
                    if (toSupport) {
                      connectToSupport();
                    } else {
                      setSupportTicketClosed(false);
                      switchToAi();
                    }
                  }}
                />
'@

# ========== Module 4: Ask AI inside the chat + suggestions above the input ==========
Edit-Code $widget @'
              {supportMode && adminTyping && !supportTicketClosed && <SupportTyping />}
'@ @'
              {lastSupportQuestion && !composerBusy && !supportTicketClosed && (
                <AskAiButton onClick={() => askAi(lastSupportQuestion)} />
              )}

              {supportMode && adminTyping && !supportTicketClosed && <SupportTyping />}
'@

Edit-Code $widget @'
                <div className="space-y-1.5">
                  {/* Hidden file input for support attachments */}
'@ @'
                <div className="space-y-1.5">
                  {supportMode && !input.trim() && !composerBusy && (
                    <SupportSuggestions
                      onPick={(text) => {
                        setInput(text);
                        textareaRef.current?.focus();
                      }}
                    />
                  )}

                  {/* Hidden file input for support attachments */}
'@

# ========== Module 5: bubbles slide in from their own side ==========
Edit-Code $rows @'
        <div className="sc-row">
          {render(m, idx)}
'@ @'
        <div className={`sc-row ${m.role === "user" ? "sc-from-right" : m.role === "system" ? "" : "sc-from-left"}`}>
          {render(m, idx)}
'@
Edit-Code "$dir/supportChat.css" @'
@keyframes sc-in { from { opacity: 0; transform: translateY(8px); } }
'@ @'
.sc-from-right { animation: sc-right .35s cubic-bezier(.22,1,.36,1); }
.sc-from-left { animation: sc-left .35s cubic-bezier(.22,1,.36,1); }
@keyframes sc-right { from { opacity: 0; transform: translate(20px, 12px) scale(.96); } }
@keyframes sc-left { from { opacity: 0; transform: translate(-20px, 12px) scale(.96); } }
@keyframes sc-in { from { opacity: 0; transform: translateY(8px); } }
'@
Edit-Code "$dir/supportChat.css" @'
  .sc-row, .sc-pop, .sc-dots i { animation: none; }
'@ @'
  .sc-row, .sc-from-right, .sc-from-left, .sc-pop, .sc-dots i { animation: none; }
'@

# ---------- All matches passed: write ----------
foreach ($file in $files.Keys) {
    $out = $files[$file]
    if ($crlf[$file]) { $out = $out.Replace("`n", "`r`n") }
    [IO.File]::WriteAllText((Join-Path $root $file), $out, $utf8)
    Write-Host "updated  $file" -ForegroundColor Green
}
[IO.File]::WriteAllText((Join-Path $root "$dir/supportSwitch.tsx"), $switchTsx, $utf8)
Write-Host "created  $dir/supportSwitch.tsx" -ForegroundColor Green
[IO.File]::WriteAllText((Join-Path $root "$dir/supportSwitch.css"), $switchCss, $utf8)
Write-Host "created  $dir/supportSwitch.css" -ForegroundColor Green
Write-Host 'Done. Restart the frontend dev server if it does not refresh by itself.' -ForegroundColor Cyan