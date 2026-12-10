import React, { useEffect, useRef, useState } from "react";
import { formatMoney, getCurrencySymbol } from "../../lib/quotationMath";

type Props = {
  value: number;
  currencyCode?: string;
  readOnly?: boolean;
  ariaLabel: string;
  onChange: (value: number) => void;
};

/** Click to edit amount; white box while editing; closes on blur / Escape / outside click. */
export const AdjustmentAmountCell: React.FC<Props> = ({
  value,
  currencyCode = "GBP",
  readOnly = false,
  ariaLabel,
  onChange,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value || 0));
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const draftRef = useRef(draft);
  const moneySym = getCurrencySymbol(currencyCode);

  draftRef.current = draft;

  useEffect(() => {
    if (!editing) setDraft(String(value || 0));
  }, [value, editing]);

  useEffect(() => {
    if (!editing) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [editing]);

  useEffect(() => {
    if (!editing) return;
    const onDoc = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) {
        const next = Math.max(0, Number(draftRef.current) || 0);
        onChange(next);
        setEditing(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [editing, onChange]);

  const commit = () => {
    const next = Math.max(0, Number(draftRef.current) || 0);
    onChange(next);
    setEditing(false);
  };

  if (readOnly) {
    return <span className="q-adjustment-amount-display">{formatMoney(value, currencyCode)}</span>;
  }

  if (!editing) {
    return (
      <button
        type="button"
        className="q-adjustment-amount-display q-adjustment-amount-display--editable"
        onClick={() => setEditing(true)}
        aria-label={`Edit ${ariaLabel}`}
      >
        {formatMoney(value, currencyCode)}
      </button>
    );
  }

  return (
    <div ref={wrapRef} className="q-adjustment-amount-field">
      <span className="q-adjustment-amount-field__sym" aria-hidden>
        {moneySym}
      </span>
      <input
        ref={inputRef}
        type="number"
        min={0}
        step={0.01}
        className="q-adjustment-amount-input"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          }
          if (e.key === "Escape") {
            e.preventDefault();
            setDraft(String(value || 0));
            setEditing(false);
          }
        }}
        aria-label={ariaLabel}
      />
    </div>
  );
};