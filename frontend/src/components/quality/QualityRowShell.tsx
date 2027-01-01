import React, { useState } from "react";
import { Pencil, Trash2, ChevronUp } from "lucide-react";

/** Har list row ki stable key + open/closed state. Naye add hue rows khule hue aate hain. */
export function useRows(count: number) {
  const [rows, setRows] = useState(() => Array.from({ length: count }, (_, i) => ({ key: i, open: false })));

  if (rows.length !== count) {
    const next = rows.slice(0, count);
    let key = next.reduce((max, r) => Math.max(max, r.key), -1);
    while (next.length < count) next.push({ key: ++key, open: true });
    setRows(next);
  }

  return {
    rows,
    toggle: (index: number) => setRows((list) => list.map((r, i) => (i === index ? { ...r, open: !r.open } : r))),
    drop: (index: number) => setRows((list) => list.filter((_, i) => i !== index)),
  };
}

export const QualityEmptyState: React.FC<{ icon: React.ReactNode; title: string; text: string }> = ({ icon, title, text }) => (
  <div className="qci-empty">
    <span className="qci-empty-icon">{icon}</span>
    <div>
      <p className="qci-empty-title">{title}</p>
      <p className="qci-empty-text">{text}</p>
    </div>
  </div>
);

interface QualityRowProps {
  open: boolean;
  onToggle: () => void;
  onRemove: () => void;
  name: string;
  summary: React.ReactNode;
  summaryClassName?: string;
  children: React.ReactNode;
}

export const QualityRow: React.FC<QualityRowProps> = ({ open, onToggle, onRemove, name, summary, summaryClassName = "", children }) => (
  <div className="qci-row">
    <div className="qci-row-head">
      <div className={`qci-row-summary ${summaryClassName}`}>{summary}</div>
      <div className="qci-row-actions">
        <button type="button" onClick={onToggle} aria-expanded={open} aria-label={`${open ? "Close" : "Edit"} ${name}`} title={open ? "Close" : "Edit"} className="qci-icon-btn">
          {open ? <ChevronUp className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
        </button>
        <button type="button" onClick={onRemove} aria-label={`Remove ${name}`} title="Remove" className="qci-icon-btn qci-icon-btn--danger">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
    {open && <div className="qci-row-body">{children}</div>}
  </div>
);
