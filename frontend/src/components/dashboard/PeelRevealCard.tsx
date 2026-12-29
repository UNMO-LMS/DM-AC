import * as React from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Check, ChevronsRight, Copy, EyeOff, Package } from "lucide-react";
import "./peelReveal.css";

type Props = {
  theme: "green" | "red" | "blue";
  brand: string;
  amount: string;
  label: string;
  code: string;
  href: string;
  hint: string;
};

export function PeelRevealCard({ theme, brand, amount, label, code, href, hint }: Props) {
  const [open, setOpen] = React.useState(false);
  const [move, slide] = React.useState(0);
  const [copied, setCopied] = React.useState(false);
  const [manual, selectCode] = React.useState(false);
  const start = React.useRef<number | null>(null);
  const dragged = React.useRef(false);
  const pos = React.useRef(0);
  const value = React.useRef<HTMLInputElement>(null);
  const foil = React.useRef<HTMLButtonElement>(null);
  const copyButton = React.useRef<HTMLButtonElement>(null);
  const uid = React.useId().replace(/:/g, "");
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  React.useEffect(() => () => clearTimeout(timer.current), []);
  function reveal() {
    setOpen(true);
    slide(0);
    pos.current = 0;
    requestAnimationFrame(() =>
      copyButton.current?.focus({ preventScroll: true }),
    );
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      value.current?.select();
      selectCode(true);
      return;
    }
    selectCode(false);
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1900);
  }
  function end(cancel = false) {
    if (start.current === null) return;
    start.current = null;
    if (!cancel && pos.current > 0.44) reveal();
    else {
      pos.current = 0;
      slide(0);
    }
  }
  return (
    <div className={"pr-gift pr-" + theme}>
      <svg className="pr-art" aria-hidden="true" viewBox="-110 -110 220 220">
        <defs>
          <linearGradient id={uid + "a"} x1="0%" x2="84%" y1="25%" y2="80%">
            {[
              "#7fccaa",
              "#f9f0cb",
              "#69b6a7",
              "#fff9c7",
              "#c0ead7",
              "#88c69f",
            ].map((color, i) => (
              <stop key={color} offset={i / 5} stopColor={color} />
            ))}
          </linearGradient>
        </defs>
        <g fill="none" stroke={"url(#" + uid + "a)"}>
          {Array.from({ length: 60 }, (_, i) => (
            <ellipse
              key={i}
              cx="44"
              cy="0"
              rx="58"
              ry="27"
              transform={"rotate(" + i * 6 + ")"}
              strokeWidth=".75"
            />
          ))}
          {Array.from({ length: 9 }, (_, i) => (
            <circle key={i} r={32 + i * 1.65} strokeWidth=".47" />
          ))}
        </g>
        <path
          fill={"url(#" + uid + "a)"}
          d="M0 -28Q0 0 28 0Q0 0 0 28Q0 0 -28 0Q0 0 0 -28"
        />
      </svg>
      <div className="pr-brand">
        {brand}
      </div>
      <div className="pr-amount">{amount}</div>
      <div className="pr-label">{label}</div>
      <div className="pr-base">
        <div className="pr-code">
          <input
            ref={value}
            readOnly
            aria-label="Order number"
            tabIndex={open ? 0 : -1}
            aria-hidden={!open}
            onFocus={(e) => e.target.select()}
            value={open || move ? code : ""}
          />
          {open && (
            <>
              <button
                type="button"
                ref={copyButton}
                title={manual ? "Use your keyboard to copy" : "Copy number"}
                aria-label={
                  copied ? "Copied" : manual ? "Number selected" : "Copy number"
                }
                onClick={copy}
              >
                {copied ? <Check size={16} /> : <Copy size={15} />}
              </button>
              <button
                type="button"
                aria-label="Cover number"
                title="Cover number"
                onClick={() => {
                  setOpen(false);
                  setCopied(false);
                  selectCode(false);
                  requestAnimationFrame(() =>
                    foil.current?.focus({ preventScroll: true }),
                  );
                }}
              >
                <EyeOff size={15} />
              </button>
              <Link className="pr-open" to={href} aria-label="Open order" title="Open order">
                <ArrowUpRight size={16} />
              </Link>
            </>
          )}
        </div>
        <button
          ref={foil}
          className="pr-foil"
          type="button"
          aria-label={hint}
          tabIndex={open ? -1 : 0}
          aria-hidden={open}
          style={{
            transform: "translateX(" + (open ? 105 : move * 100) + "%)",
            transition: move ? "none" : undefined,
          }}
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return;
            dragged.current = false;
            start.current = e.clientX;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (start.current === null || !e.isPrimary) return;
            const dx = e.clientX - start.current;
            if (Math.abs(dx) > 5) dragged.current = true;
            pos.current = Math.max(
              0,
              Math.min(1, dx / e.currentTarget.offsetWidth),
            );
            slide(pos.current);
          }}
          onPointerUp={(e) => {
            if (e.isPrimary) end();
          }}
          onLostPointerCapture={() => end(true)}
          onPointerCancel={() => end(true)}
          onClick={(e) => {
            if (!open && (!dragged.current || !e.detail)) reveal();
          }}
        >
          <ChevronsRight size={17} />
          <span>{hint}</span>
          <Package size={15} />
        </button>
      </div>
      <span role="status" className="pr-feedback">
        {manual ? "Select and copy the number" : copied ? "Copied" : ""}
      </span>
    </div>
  );
}