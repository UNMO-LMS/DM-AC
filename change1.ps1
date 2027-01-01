# change4.ps1 - richer AI welcome screen, one-row support suggestions (frontend only, needs change2 + change3)
$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$dir = 'frontend/src/components/ai'
$widget = "$dir/AiAssistantWidget.tsx"
$switchCss = "$dir/supportSwitch.css"

if (-not (Test-Path (Join-Path $root $widget))) { throw "Run this from the Code2 folder ($widget not found in $root)." }
$current = [IO.File]::ReadAllText((Join-Path $root $widget))
if (-not $current.Contains('aiShowcase')) { throw 'Run change2.ps1 first.' }
if (-not $current.Contains('askAiRef')) { throw 'Run change3.ps1 first.' }
if ($current.Contains('AI welcome keeps the top in view')) { Write-Host 'change4 is already applied.' -ForegroundColor Yellow; return }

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

# ========== Module 1: welcome screen ==========
$tsx = @'
import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Activity, BarChart3, Copy, HelpCircle, ListChecks, MessageSquare, RotateCcw, ShoppingCart, Sparkles, Users } from "lucide-react";
import "./aiShowcase.css";

const CARDS = [
  { icon: AlertTriangle, title: "Overdue jobs", note: "What is running late", ask: "Show overdue jobs" },
  { icon: Activity, title: "Running now", note: "Jobs in progress", ask: "How many jobs are currently running?" },
  { icon: BarChart3, title: "Job summary", note: "Status breakdown", ask: "Give me a job status summary" },
  { icon: ShoppingCart, title: "Sales orders", note: "Browse the list", ask: "List sales orders" },
  { icon: Users, title: "Customers", note: "Browse the list", ask: "List customers" },
];

const DEMO_QUESTION = "Which jobs are overdue right now?";
const DEMO_ANSWER = "AmpraCore AI looks through your jobs and lists the late ones here in the chat, so you can open them right away.";

/* Demo steps: 0 idle, 1 select the question, 2 toolbar, 3 menu, 4 answer */
const STEP_MS = [0, 900, 1100, 1100];

function Showcase({ disabled, onAsk }: { disabled?: boolean; onAsk: (question: string) => void }) {
  const [step, setStep] = useState(0);
  const [typed, setTyped] = useState(0);

  useEffect(() => {
    if (step === 0 || step === 4) return;
    const timer = window.setTimeout(() => setStep((s) => s + 1), STEP_MS[step]);
    return () => window.clearTimeout(timer);
  }, [step]);

  useEffect(() => {
    if (step !== 4 || typed >= DEMO_ANSWER.length) return;
    const timer = window.setTimeout(() => setTyped((n) => n + 1), 25);
    return () => window.clearTimeout(timer);
  }, [step, typed]);

  return (
    <div className="as-stage">
      <div className="as-beam" aria-hidden />
      <div className="as-floor" aria-hidden />
      <div className="as-box">
        <div className="as-box-head">
          <span>How to use AI in AmpraCore</span>
          {step === 0 ? (
            <button type="button" className="as-magic" onClick={() => setStep(1)}>
              <Sparkles className="w-3 h-3" /> Click to see magic
            </button>
          ) : (
            <button type="button" className="as-magic" onClick={() => { setStep(0); setTyped(0); }}>
              <RotateCcw className="w-3 h-3" /> Reset
            </button>
          )}
        </div>
        <div className="as-question">
          <i aria-hidden />
          <span className={step >= 1 && step < 4 ? "as-selected" : ""}>{DEMO_QUESTION}</span>
        </div>

        {step === 2 && (
          <div className="as-float as-tools" aria-hidden>
            <b>B</b><b><em>I</em></b><b><u>U</u></b><span><Sparkles className="w-3 h-3" /> AI</span>
          </div>
        )}
        {step === 3 && (
          <div className="as-float as-list" aria-hidden>
            <span className="as-list-input">Ask anything to AI...</span>
            <span>Summarize</span>
            <span className="as-list-on">Answer the question</span>
          </div>
        )}
        {step === 4 && (
          <div className="as-answer">
            <p aria-live="polite">{DEMO_ANSWER.slice(0, typed)}</p>
            {typed >= DEMO_ANSWER.length && (
              <button type="button" disabled={disabled} onClick={() => onAsk(DEMO_QUESTION)}>Ask it now</button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function AiWelcome({ name, disabled, onAsk }: { name: string; disabled?: boolean; onAsk: (question: string) => void }) {
  return (
    <div className="as-hero">
      <div className="as-stars" aria-hidden><i /><i /><i /></div>
      <span className="as-badge">AI Assistant</span>
      <h4 className="as-title">Hello {name}, ask your AI assistant</h4>
      <p className="as-sub">Find answers about your orders, jobs, inventory and customers, right from this chat.</p>

      <Showcase disabled={disabled} onAsk={onAsk} />

      <h5 className="as-heading">What can you do with AmpraCore AI?</h5>
      <div className="as-cards">
        {CARDS.map(({ icon: Icon, title, note, ask }) => (
          <button key={title} type="button" className="as-card" disabled={disabled} onClick={() => onAsk(ask)}>
            <Icon className="w-4 h-4 as-card-icon" strokeWidth={1.5} />
            <span className="as-card-title">{title}</span>
            <span className="as-card-note">{note}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Reveals a new AI reply letter by letter. Long replies finish in about 2.5 seconds. */
export function TypedReply({ text, render, scrollRef }: {
  text: string;
  render: (value: string) => string;
  scrollRef: RefObject<HTMLDivElement | null>;
}) {
  const [count, setCount] = useState(() =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ? text.length : 0);
  const done = count >= text.length;

  useEffect(() => {
    if (done) return;
    const step = Math.max(1, Math.ceil(text.length / 100));
    const timer = window.setTimeout(() => setCount((c) => c + step), 25);
    return () => window.clearTimeout(timer);
  }, [count, done, text.length]);

  useEffect(() => {
    const box = scrollRef.current;
    if (box && box.scrollHeight - box.scrollTop - box.clientHeight < 80) box.scrollTop = box.scrollHeight;
  }, [count, scrollRef]);

  return <div className={done ? undefined : "as-typing"} dangerouslySetInnerHTML={{ __html: render(text.slice(0, count)) }} />;
}

/** Select text inside the chat to get a small AI menu. */
export function SelectionMenu({ containerRef, disabled, onAsk, onQuote }: {
  containerRef: RefObject<HTMLDivElement | null>;
  disabled?: boolean;
  onAsk: (question: string) => void;
  onQuote: (text: string) => void;
}) {
  const [sel, setSel] = useState<{ text: string; x: number; y: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = containerRef.current;
    const read = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      const s = window.getSelection();
      const text = s?.toString().trim() || "";
      if (!box || !s || !text || !s.rangeCount || !box.contains(s.anchorNode) || !box.contains(s.focusNode)) {
        setSel(null);
        return;
      }
      const rect = s.getRangeAt(0).getBoundingClientRect();
      const x = Math.min(Math.max(rect.left + rect.width / 2, 150), window.innerWidth - 150);
      setSel({ text: text.slice(0, 600), x, y: Math.max(rect.top - 46, 8) });
    };
    const hide = () => setSel(null);
    document.addEventListener("mouseup", read);
    document.addEventListener("keyup", read);
    box?.addEventListener("scroll", hide);
    window.addEventListener("resize", hide);
    return () => {
      document.removeEventListener("mouseup", read);
      document.removeEventListener("keyup", read);
      box?.removeEventListener("scroll", hide);
      window.removeEventListener("resize", hide);
    };
  }, [containerRef]);

  if (!sel) return null;

  const run = (action: () => void) => {
    action();
    window.getSelection()?.removeAllRanges();
    setSel(null);
  };

  return createPortal(
    <div ref={menuRef} className="as-menu" style={{ left: sel.x, top: sel.y }} role="toolbar"
      aria-label="AI actions for selected text" onMouseDown={(e) => e.preventDefault()}>
      <button type="button" disabled={disabled} onClick={() => run(() => onAsk(`Explain this: "${sel.text}"`))}>
        <HelpCircle className="w-3.5 h-3.5" /> Explain
      </button>
      <button type="button" disabled={disabled} onClick={() => run(() => onAsk(`Summarize this: "${sel.text}"`))}>
        <ListChecks className="w-3.5 h-3.5" /> Summarize
      </button>
      <button type="button" onClick={() => run(() => onQuote(`"${sel.text}" `))}>
        <MessageSquare className="w-3.5 h-3.5" /> Ask AI
      </button>
      <button type="button" aria-label="Copy" title="Copy" onClick={() => run(() => void navigator.clipboard?.writeText(sel.text))}>
        <Copy className="w-3.5 h-3.5" />
      </button>
    </div>,
    document.body,
  );
}
'@

$css = @'
.as-hero { position: relative; overflow: hidden; isolation: isolate; flex-shrink: 0; min-height: calc(100% + 24px);
  margin: -12px -12px -12px -8px; padding: 22px 14px 20px; text-align: center; color: #efedfd; background: #05000f; }
.as-stars { position: absolute; inset: 0; z-index: -1; pointer-events: none; }
.as-stars i { position: absolute; left: 0; top: 0; width: 1px; height: 1px; border-radius: 50%;
  box-shadow: 30px 40px #fff, 95px 180px #fff, 160px 90px #fff, 220px 460px #fff, 300px 30px #fff, 390px 200px #fff,
    60px 520px #fff, 260px 340px #fff, 350px 610px #fff, 130px 680px #fff;
  animation: as-rise 30s linear infinite; }
.as-stars i:nth-child(2) { width: 2px; height: 2px; opacity: .45; left: 25px; animation-duration: 44s; animation-delay: -12s; }
.as-stars i:nth-child(3) { opacity: .35; left: 55px; animation-duration: 36s; animation-delay: -20s; }
.as-badge { display: inline-block; padding: 3px 11px; border-radius: 999px; font-size: 10px; font-weight: 600; color: #d6c9ff;
  background: rgba(139,92,246,.1); border: 1px solid rgba(167,139,250,.28); box-shadow: inset 0 0 12px rgba(139,92,246,.18); }
.as-title { margin: 10px auto 0; max-width: 300px; font-size: 21px; line-height: 1.2; font-weight: 600; letter-spacing: -.01em; text-wrap: balance;
  background: linear-gradient(180deg, #fff, #b9aee6); -webkit-background-clip: text; background-clip: text; color: transparent; }
.as-sub { margin: 8px auto 0; max-width: 300px; font-size: 11.5px; line-height: 1.55; color: rgba(239,237,253,.6); }

.as-stage { position: relative; min-height: 180px; margin-top: 2px; padding-top: 22px; }
.as-beam { position: absolute; left: 50%; top: 0; width: 46%; height: 128px; transform: translateX(-50%); filter: blur(12px);
  background: linear-gradient(180deg, transparent, rgba(124,58,237,.45) 55%, #a855f7 100%); animation: as-glow 4s ease-in-out infinite alternate; }
.as-floor { position: absolute; left: -30%; right: -30%; top: 124px; height: 100px; transform: perspective(170px) rotateX(58deg);
  transform-origin: top center;
  background: radial-gradient(45% 85% at 50% 0%, rgba(168,85,247,.85), transparent 75%),
    repeating-linear-gradient(90deg, rgba(167,139,250,.28) 0 1px, transparent 1px 30px),
    repeating-linear-gradient(0deg, rgba(167,139,250,.28) 0 1px, transparent 1px 22px);
  -webkit-mask-image: radial-gradient(60% 100% at 50% 0%, #000 30%, transparent); mask-image: radial-gradient(60% 100% at 50% 0%, #000 30%, transparent); }
.as-box { position: relative; z-index: 1; margin: 0 auto; max-width: 340px; padding: 13px 14px; text-align: left; border-radius: 14px;
  background: rgba(14,6,34,.82); border: 1px solid rgba(167,139,250,.28); backdrop-filter: blur(8px);
  box-shadow: 0 0 0 4px rgba(139,92,246,.08), 0 18px 40px -12px rgba(124,58,237,.6), inset 0 0 24px rgba(139,92,246,.12); }
.as-box-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11.5px; font-weight: 600; }
.as-magic { display: inline-flex; align-items: center; gap: 4px; flex-shrink: 0; font-size: 10.5px; font-weight: 600; color: #d8a8ff; }
.as-magic:hover { color: #fff; text-shadow: 0 0 10px #a855f7; }
.as-question { display: flex; align-items: center; gap: 8px; margin-top: 12px; font-size: 11.5px; color: rgba(239,237,253,.75); }
.as-question i { width: 4px; height: 4px; border-radius: 50%; background: #a78bfa; flex-shrink: 0; }
.as-question span { background: linear-gradient(rgba(139,92,246,.45), rgba(139,92,246,.45)) left / 0 100% no-repeat; }
.as-question .as-selected { background-size: 100% 100%; animation: as-select .8s cubic-bezier(.6,.6,0,1); }
.as-float { position: absolute; z-index: 2; left: 50%; top: 100%; margin-top: -6px; transform: translateX(-50%);
  background: #17102b; border: 1px solid rgba(167,139,250,.3); border-radius: 10px; box-shadow: 0 14px 30px -8px #000;
  font-size: 11px; animation: as-menu-in .6s cubic-bezier(.6,.6,0,1); }
.as-tools { display: flex; align-items: center; gap: 2px; padding: 4px; white-space: nowrap; }
.as-tools b { width: 24px; text-align: center; color: #a7a2c2; }
.as-tools span { display: inline-flex; align-items: center; gap: 4px; padding: 4px 9px; border-radius: 7px; color: #e9d5ff; background: rgba(139,92,246,.28); }
.as-list { display: flex; flex-direction: column; width: 200px; padding: 4px; }
.as-list span { padding: 6px 8px; border-radius: 6px; }
.as-list .as-list-input { color: #7d769d; border-bottom: 1px solid rgba(167,139,250,.2); border-radius: 0; }
.as-list .as-list-on { background: rgba(139,92,246,.28); }
.as-answer { margin-top: 10px; padding-top: 10px; border-top: 1px solid rgba(167,139,250,.22); font-size: 11.5px; line-height: 1.55;
  animation: as-in .6s cubic-bezier(.6,.6,0,1); }
.as-answer p { min-height: 54px; color: #ddd6fe; }
.as-answer button { display: block; margin: 8px 0 0 auto; padding: 5px 12px; border-radius: 8px; font-size: 11px; font-weight: 600;
  color: #fff; background: linear-gradient(90deg, #7c3aed, #a855f7); }
.as-answer button:disabled { opacity: .5; }

.as-heading { margin-top: 8px; font-size: 14px; font-weight: 600; }
.as-cards { display: flex; flex-wrap: wrap; justify-content: center; margin-top: 10px; }
.as-card { position: relative; display: flex; flex-direction: column; align-items: center; gap: 3px; width: 33.33%; padding: 12px 4px 11px;
  transition: background .25s; animation: as-in .6s cubic-bezier(.6,.6,0,1) backwards; }
.as-card::before, .as-card::after { content: ""; position: absolute; pointer-events: none; }
.as-card::before { left: 0; right: 0; bottom: 0; height: 1px; background: linear-gradient(90deg, transparent, rgba(167,139,250,.28), transparent); }
.as-card::after { top: 0; bottom: 0; right: 0; width: 1px; background: linear-gradient(transparent, rgba(167,139,250,.28), transparent); }
.as-card:nth-child(3)::after, .as-card:nth-child(5)::after { display: none; }
.as-card:nth-child(2) { animation-delay: .07s; }
.as-card:nth-child(3) { animation-delay: .14s; }
.as-card:nth-child(4) { animation-delay: .21s; }
.as-card:nth-child(5) { animation-delay: .28s; }
.as-card:hover:not(:disabled) { background: radial-gradient(closest-side, rgba(139,92,246,.22), transparent); }
.as-card:disabled { opacity: .5; }
.as-card-icon { color: #b7a6f5; margin-bottom: 4px; }
.as-card-title { font-size: 11px; font-weight: 600; color: #efedfd; }
.as-card-note { font-size: 10px; color: rgba(239,237,253,.5); }
.as-typing::after { content: ""; display: inline-block; width: 7px; height: 13px; margin-left: 2px; vertical-align: -2px;
  border-radius: 2px; background: linear-gradient(#ec4899, #8b0000); }
.as-menu { position: fixed; z-index: 200; display: flex; gap: 2px; padding: 4px; border-radius: 12px; transform: translateX(-50%);
  background: #17101c; border: 1px solid rgba(255,255,255,.14); box-shadow: 0 12px 30px -8px rgba(0,0,0,.55);
  animation: as-menu-in .35s cubic-bezier(.6,.6,0,1); }
.as-menu button { display: inline-flex; align-items: center; gap: 5px; padding: 6px 8px; border-radius: 8px; font-size: 11px;
  font-weight: 600; color: #f3f4f6; white-space: nowrap; }
.as-menu button:hover:not(:disabled) { background: rgba(255,255,255,.1); }
.as-menu button:disabled { opacity: .45; }
@keyframes as-rise { from { transform: translateY(0); } to { transform: translateY(-720px); } }
@keyframes as-glow { from { opacity: .6; } to { opacity: 1; } }
@keyframes as-select { from { background-size: 0 100%; } }
@keyframes as-in { from { opacity: 0; transform: translateY(25px) scale(.8); } }
@keyframes as-menu-in { from { opacity: 0; transform: translateX(-50%) translateY(25px) scale(.4); } }
@media (prefers-reduced-motion: reduce) {
  .as-stars i, .as-beam, .as-card, .as-menu, .as-float, .as-answer, .as-question .as-selected { animation: none; }
}
'@

# ========== Module 2: widget (start at the top, no date pill on the welcome screen) ==========
Edit-Code $widget @'
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
'@ @'
    // AI welcome keeps the top in view; chats stick to the latest message
    if (scrollRef.current) {
      scrollRef.current.scrollTop = messages.length || supportMode ? scrollRef.current.scrollHeight : 0;
    }
'@
Edit-Code $widget @'
  }, [messages, sending, adminTyping]);
'@ @'
  }, [messages, sending, adminTyping, supportMode]);
'@
Edit-Code $widget @'
              {messages.length === 0 && (
                <div className="sc-divider">
'@ @'
              {messages.length === 0 && supportMode && (
                <div className="sc-divider">
'@

# ========== Module 3: support header text and suggestions ==========
Edit-Code $widget '"Connected with Support Team"' '"Support Team"'
Edit-Code $switchCss '.ms-chips { display: flex; flex-wrap: wrap; gap: 6px; }' '.ms-chips { display: flex; gap: 6px; overflow-x: auto; padding: 2px 0 4px; scrollbar-width: thin; }'
Edit-Code $switchCss '.ms-chip { display: inline-flex;' '.ms-chip { flex-shrink: 0; white-space: nowrap; display: inline-flex;'

# ---------- All matches passed: write ----------
foreach ($file in $files.Keys) {
    $out = $files[$file]
    if ($crlf[$file]) { $out = $out.Replace("`n", "`r`n") }
    [IO.File]::WriteAllText((Join-Path $root $file), $out, $utf8)
    Write-Host "updated  $file" -ForegroundColor Green
}
[IO.File]::WriteAllText((Join-Path $root "$dir/aiShowcase.tsx"), $tsx, $utf8)
[IO.File]::WriteAllText((Join-Path $root "$dir/aiShowcase.css"), $css, $utf8)
Write-Host "updated  $dir/aiShowcase.tsx, aiShowcase.css" -ForegroundColor Green
Write-Host 'Done. Refresh the browser.' -ForegroundColor Cyan