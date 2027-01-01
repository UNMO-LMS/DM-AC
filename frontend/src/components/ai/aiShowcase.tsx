import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Activity, BarChart3, Copy, HelpCircle, ListChecks, MessageSquare, ShoppingCart, Sparkles, Users } from "lucide-react";
import "./aiShowcase.css";

const CARDS = [
  { icon: AlertTriangle, title: "Overdue jobs", note: "What is running late", ask: "Show overdue jobs" },
  { icon: Activity, title: "Running now", note: "Jobs in progress", ask: "How many jobs are currently running?" },
  { icon: BarChart3, title: "Job summary", note: "Status breakdown", ask: "Give me a job status summary" },
  { icon: ShoppingCart, title: "Sales orders", note: "Browse the list", ask: "List sales orders" },
  { icon: Users, title: "Customers", note: "Browse the list", ask: "List customers" },
];

export function AiWelcome({ name, disabled, onAsk }: { name: string; disabled?: boolean; onAsk: (question: string) => void }) {
  return (
    <div className="as-hero">
      <div className="as-stars" aria-hidden><i /><i /><i /></div>
      <span className="as-badge"><Sparkles className="w-3 h-3" /> AmpraCore AI</span>
      <h4 className="as-title">Hello {name}!</h4>
      <p className="as-sub">Ask about your orders, jobs, inventory or customers.</p>
      <div className="as-cards">
        {CARDS.map(({ icon: Icon, title, note, ask }) => (
          <button key={title} type="button" className="as-card" disabled={disabled} onClick={() => onAsk(ask)}>
            <Icon className="w-4 h-4 as-card-icon" />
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