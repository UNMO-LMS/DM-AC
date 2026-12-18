import React, { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { formatMoney, getCurrencySymbol, MAX_DISCOUNT_PERCENT } from "../../lib/quotationMath";

type Props = {
  value: number;
  currencyCode?: string;
  readOnly?: boolean;
  ariaLabel: string;
  onChange: (value: number) => void;
  /** When "percent", show/edit as 10% … 100% (capped). */
  mode?: "amount" | "percent";
  max?: number;
};

/** Click to edit amount or percent; white box while editing; closes on blur / Escape / outside click. */
export const AdjustmentAmountCell: React.FC<Props> = ({
  value,
  currencyCode = "GBP",
  readOnly = false,
  ariaLabel,
  onChange,
  mode = "amount",
  max,
}) => {
  const isPercent = mode === "percent";
  const maxValue = max ?? (isPercent ? MAX_DISCOUNT_PERCENT : undefined);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value || 0));
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const draftRef = useRef(draft);
  // change86: Escape / start-value tracking for live commit
  const escapedRef = useRef(false);
  const startValueRef = useRef(Number(value) || 0);
  const moneySym = getCurrencySymbol(currencyCode);

  draftRef.current = draft;

  // change86: typing ke dauran value parent state mein bhejo (edit mode band kiye baghair)
  const pushLive = (text: string) => {
    const n = Number(text);
    if (text.trim() === "" || !Number.isFinite(n) || n < 0) return;
    if (maxValue != null && n > maxValue) return;
    onChange(n);
  };

  const commit = useCallback(() => {
    const raw = Number(draftRef.current);
    if (Number.isFinite(raw) && maxValue != null && raw > maxValue) {
      toast.error(
        isPercent
          ? `Discount cannot exceed ${maxValue}%`
          : `Value cannot exceed ${formatMoney(maxValue, currencyCode)}`,
        { id: "adjustment-max-error" }
      );
      setDraft(String(value || 0));
      setEditing(false);
      return;
    }
    const next = Math.max(0, Number.isFinite(raw) ? raw : 0);
    onChange(next);
    setEditing(false);
  }, [currencyCode, isPercent, maxValue, onChange, value]);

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
        commit();
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [editing, commit]);

  const display = isPercent
    ? `${Math.round((Number(value) || 0) * 10) / 10}%`
    : formatMoney(value, currencyCode);

  if (readOnly) {
    return <span className="q-adjustment-amount-display">{display}</span>;
  }

  if (!editing) {
    return (
      <button
        type="button"
        className="q-adjustment-amount-display q-adjustment-amount-display--editable"
        onClick={() => {
          escapedRef.current = false;
          startValueRef.current = Number(value) || 0;
          setEditing(true);
        }}
        aria-label={`Edit ${ariaLabel}`}
      >
        {display}
      </button>
    );
  }

  return (
    <div ref={wrapRef} className="q-adjustment-amount-field">
      {!isPercent ? (
        <span className="q-adjustment-amount-field__sym" aria-hidden>
          {moneySym}
        </span>
      ) : null}
      <input
        ref={inputRef}
        type="number"
        min={0}
        max={maxValue}
        step={isPercent ? 1 : 0.01}
        className="q-adjustment-amount-input"
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          pushLive(e.target.value);
        }}
        onBlur={(e) => {
          if (escapedRef.current) return;
          const next = e.relatedTarget as Node | null;
          if (next && wrapRef.current?.contains(next)) return;
          commit();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          }
          if (e.key === "Escape") {
            e.preventDefault();
            escapedRef.current = true;
            if ((Number(value) || 0) !== startValueRef.current) onChange(startValueRef.current);
            setDraft(String(value || 0));
            setEditing(false);
          }
        }}
        aria-label={ariaLabel}
      />
      {isPercent ? (
        <span className="q-adjustment-amount-field__sym" aria-hidden>
          %
        </span>
      ) : null}
    </div>
  );
};