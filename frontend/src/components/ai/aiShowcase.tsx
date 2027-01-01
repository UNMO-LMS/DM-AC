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