import React, { useEffect, useState } from "react";
import { FileText, Headphones, Smile, SmilePlus } from "lucide-react";
import "./supportChat.css";

const EMOJIS = ["\u{1F600}", "\u{1F602}", "\u{1F60A}", "\u{1F60D}", "\u{1F914}", "\u{1F605}", "\u{1F622}", "\u{1F621}",
  "\u{1F44D}", "\u{1F44E}", "\u{1F64F}", "\u{1F44F}", "\u{1F4AA}", "\u{1F389}", "\u2705", "\u274C",
  "\u2764\uFE0F", "\u{1F525}", "\u{1F440}", "\u{1F4CE}", "\u{1F6E0}\uFE0F", "\u2699\uFE0F", "\u{1F4E6}", "\u23F3"];
const REACTIONS = ["\u{1F44D}", "\u2764\uFE0F", "\u{1F602}", "\u{1F62E}", "\u{1F64F}", "\u2705"];
const STORE = "support_reactions_v1";

interface Msg { id?: string | number; role: string; createdAt?: string }

function readReactions(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(STORE) || "{}"); } catch { return {}; }
}

function dayLabel(d: Date): string {
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const full = d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  if (d.toDateString() === today.toDateString()) return `Today, ${full}`;
  if (d.toDateString() === yesterday.toDateString()) return `Yesterday, ${full}`;
  return full;
}

/** Reaction picker. Saved in this browser only (the support API has no reactions yet). */
function Reactions({ id, mine }: { id: string; mine: boolean }) {
  const [value, setValue] = useState(() => readReactions()[id] || "");
  const [open, setOpen] = useState(false);
  const choose = (emoji: string) => {
    const next = emoji === value ? "" : emoji;
    const all = readReactions();
    if (next) all[id] = next; else delete all[id];
    try { localStorage.setItem(STORE, JSON.stringify(all)); } catch { /* storage unavailable */ }
    setValue(next);
    setOpen(false);
  };
  return (
    <div className={`flex items-center gap-1 mt-0.5 ${mine ? "justify-end pr-1" : "pl-10"}`} onMouseLeave={() => setOpen(false)}>
      {value && (
        <button type="button" onClick={() => choose(value)} title="Remove reaction"
          className="sc-pop px-2 rounded-full bg-white border border-emerald-200 shadow-sm text-sm">{value}</button>
      )}
      <button type="button" onClick={() => setOpen((v) => !v)} aria-label="Add reaction"
        className="sc-react p-1 rounded-full text-gray-400 hover:text-emerald-700 hover:bg-emerald-100"><SmilePlus className="w-3.5 h-3.5" /></button>
      {open && (
        <div className="sc-pop flex gap-0.5 px-1.5 py-0.5 rounded-full bg-white border border-gray-200 shadow-md">
          {REACTIONS.map((e) => (
            <button key={e} type="button" onClick={() => choose(e)} className="text-base hover:scale-125 transition-transform">{e}</button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Renders messages with a day divider on each new date, entry animation and reactions. */
export function withDayDividers<T extends Msg>(
  messages: T[],
  supportMode: boolean,
  render: (m: T, idx: number) => React.ReactNode,
): React.ReactNode {
  let lastDay = "";
  return messages.map((m, idx) => {
    const date = m.createdAt ? new Date(m.createdAt) : null;
    const day = date ? date.toDateString() : lastDay;
    const showDivider = !!date && day !== lastDay;
    lastDay = day;
    const key = String(m.id ?? `${m.role}-${m.createdAt ?? idx}`);
    return (
      <React.Fragment key={key}>
        {showDivider && (
          <div className="sc-divider" role="separator"><span>{dayLabel(date as Date)}</span></div>
        )}
        <div className={`sc-row ${m.role === "user" ? "sc-from-right" : m.role === "system" ? "" : "sc-from-left"}`}>
          {render(m, idx)}
          {supportMode && (m.role === "user" || m.role === "support") && <Reactions id={key} mine={m.role === "user"} />}
        </div>
      </React.Fragment>
    );
  });
}

export function SupportTyping() {
  return (
    <div className="sc-row flex items-end gap-1.5" aria-live="polite">
      <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
        <Headphones className="w-4 h-4" />
      </div>
      <div className="bg-white border border-emerald-100 rounded-[20px] px-4 py-2.5 shadow-sm flex items-center gap-2 text-xs text-emerald-800">
        Support is typing
        <span className="sc-dots" aria-hidden><i /><i /><i /></span>
      </div>
    </div>
  );
}

export function EmojiPicker({ inputRef, value, onChange, disabled }: {
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const insert = (emoji: string) => {
    const el = inputRef.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    onChange(value.slice(0, start) + emoji + value.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };
  return (
    <div className="relative mb-1 shrink-0" onKeyDown={(e) => e.key === "Escape" && setOpen(false)} onMouseLeave={() => setOpen(false)}>
      {open && !disabled && (
        <div className="absolute bottom-8 left-0 pb-2 z-20">
          <div className="sc-pop w-[232px] grid grid-cols-8 gap-0.5 p-2 rounded-2xl bg-white border border-gray-200 shadow-xl">
            {EMOJIS.map((e) => (
              <button key={e} type="button" onClick={() => insert(e)} className="w-7 h-7 rounded-lg hover:bg-emerald-50 text-lg">{e}</button>
            ))}
          </div>
        </div>
      )}
      <button type="button" disabled={disabled} onClick={() => setOpen((v) => !v)} aria-label="Add emoji" title="Add emoji"
        className="w-8 h-8 rounded-full flex items-center justify-center text-emerald-600 hover:bg-emerald-50 disabled:opacity-40">
        <Smile className="w-4 h-4" />
      </button>
    </div>
  );
}

export function FileThumb({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file.type.startsWith("image/")) { setUrl(""); return; }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return (
    <>
      {url ? <img src={url} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" /> : <FileText className="w-4 h-4 shrink-0" />}
      <span className="text-[10px] opacity-60 shrink-0">{Math.max(1, Math.round(file.size / 1024))} KB</span>
    </>
  );
}