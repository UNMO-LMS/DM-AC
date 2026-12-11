import { useCallback, useEffect, useState } from "react";
import type { CardItem, LoginKind, View } from "./types";
import { PIN_LENGTH, VIEW_TEXT } from "./data";
import { PinPad } from "./PinPad";
import { StatusBadge } from "./StatusBadge";
import { EyeIcon, EyeOffIcon, SwapIcon, TerminalPromptIcon } from "./icons";

interface Props {
  view: View;
  selected: CardItem | null;
  onChangeSelection: () => void;
  onLogin: (kind: LoginKind, pin: string, item: CardItem | null) => Promise<string>;
}

export function LoginPanel({ view, selected, onChangeSelection, onLogin }: Props) {
  const [pin, setPin] = useState("");
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const { noun, nounTitle } = VIEW_TEXT[view];
  const hasSelection = selected !== null;
  const complete = pin.length === PIN_LENGTH;

  const addDigit = useCallback(
    (d: string) => {
      if (!hasSelection || busy) return;
      setMessage("");
      setPin((p) => (p.length < PIN_LENGTH ? p + d : p));
    },
    [hasSelection, busy],
  );
  const del = useCallback(() => setPin((p) => p.slice(0, -1)), []);
  const clear = useCallback(() => setPin(""), []);

  const submitOperator = useCallback(async () => {
    if (!hasSelection || pin.length !== PIN_LENGTH || busy) return;
    setBusy(true);
    try {
      setMessage(await onLogin("operator", pin, selected));
    } catch {
      setMessage("Something went wrong. Please try again.");
    } finally {
      setPin("");
      setBusy(false);
    }
  }, [hasSelection, pin, busy, onLogin, selected]);

  const submitAdmin = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      setMessage(await onLogin("admin", "", selected));
    } catch {
      setMessage("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }, [busy, onLogin, selected]);

  useEffect(() => {
    if (!hasSelection) return;
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement;
      if (el instanceof HTMLElement && el.getAttribute("role") === "button") return;
      if (e.key >= "0" && e.key <= "9") addDigit(e.key);
      else if (e.key === "Backspace") del();
      else if (e.key === "Escape") clear();
      else if (e.key === "Enter" && !(el instanceof HTMLButtonElement)) void submitOperator();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hasSelection, addDigit, del, clear, submitOperator]);

  return (
    <div className="login">
      <h2 className="login__title">Machinist Login</h2>
      <p className="login__sub">
        {hasSelection
          ? `Enter your ${PIN_LENGTH}-digit PIN to clock in`
          : `Select your ${noun} on the left to continue`}
      </p>

      {hasSelection && selected ? (
        <section className="selected" aria-label={`Selected ${noun}`}>
          <div className="selected__head">
            <span>Selected Workcenter</span>
            <button type="button" className="textlink" onClick={onChangeSelection}>
              <SwapIcon width={13} height={13} /> Change {noun}
            </button>
          </div>
          <div className="selected__card">
            <div>
              <div className="selected__name">{selected.name}</div>
              <div className="selected__meta">
                <StatusBadge status={selected.status} statusHint={selected.statusHint} light />
                <span>{selected.person ? selected.person.name : selected.personFallback}</span>
              </div>
            </div>
            <span className="selected__avatar">{selected.person ? selected.person.initials : "--"}</span>
          </div>
        </section>
      ) : (
        <div className="placeholder">
          <TerminalPromptIcon className="placeholder__icon" />
          <strong>Tap a {nounTitle} Card</strong>
          <p>Choose any workcenter from the Live Shop Floor grid to unlock PIN entry.</p>
        </div>
      )}

      <div className="pinrow">
        <span>Enter your PIN</span>
        <span>{PIN_LENGTH}-digit operator PIN</span>
      </div>
      <div className={`pinfield${hasSelection ? "" : " pinfield--off"}`}>
        <div className="pinfield__dots" aria-label={`${pin.length} of ${PIN_LENGTH} digits entered`}>
          {Array.from({ length: PIN_LENGTH }, (_, i) => (
            <span key={i} className={`pindot${i < pin.length ? " pindot--on" : ""}`}>
              {visible && i < pin.length ? pin[i] : ""}
            </span>
          ))}
        </div>
        <button
          type="button"
          className="eye"
          disabled={!hasSelection}
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide PIN" : "Show PIN"}
        >
          {visible ? <EyeOffIcon width={20} height={20} /> : <EyeIcon width={20} height={20} />}
        </button>
      </div>

      <PinPad disabled={!hasSelection || busy} onDigit={addDigit} onClear={clear} onDelete={del} />

      <p className="login__msg" role="status" aria-live="polite">
        {message}
      </p>

      <button
        type="button"
        className={`btn btn--primary${hasSelection && complete ? " btn--ready" : ""}`}
        disabled={!hasSelection || !complete || busy}
        onClick={() => void submitOperator()}
      >
        {busy ? "Please wait…" : "Login to Portal"}
      </button>
      <button type="button" className="btn btn--outline" disabled={busy} onClick={() => void submitAdmin()}>
        Admin / Director Login
      </button>
    </div>
  );
}
