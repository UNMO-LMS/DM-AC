import { useCallback, useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUpDown, Check, ChevronDown, Copy, RotateCcw } from "lucide-react";

// Design: Currency Swap (21st.dev). Rates: api.frankfurter.dev (European Central Bank, rozana)
const CURRENCIES = [
  { code: "GBP", name: "British pound", symbol: "\u00a3", color: "#7a3fd1" },
  { code: "USD", name: "US dollar", symbol: "$", color: "#1f8a5b" },
  { code: "EUR", name: "Euro", symbol: "\u20ac", color: "#2f5bea" },
  { code: "AED", name: "UAE dirham", symbol: "AED", color: "#c2691a" },
  { code: "CAD", name: "Canadian dollar", symbol: "C$", color: "#e0393e" },
  { code: "AUD", name: "Australian dollar", symbol: "A$", color: "#d6457f" },
];
type Currency = (typeof CURRENCIES)[number];
// AED ECB list mein nahi: dollar se fixed peg
const AED_PER_USD = 3.6725;

type Day = Record<string, number>; // 1 GBP = x
const money = (v: number) => v.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function useRates() {
  const [days, setDays] = useState<{ date: string; rates: Day }[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback((signal?: AbortSignal) => {
    setFailed(false);
    const start = new Date(Date.now() - 31 * 86400000).toISOString().slice(0, 10);
    fetch(`https://api.frankfurter.dev/v1/${start}..?base=GBP&symbols=USD,EUR,CAD,AUD`, { signal })
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json();
      })
      .then((body: { rates: Record<string, Day> }) => {
        const list = Object.keys(body.rates)
          .sort()
          .map((date) => {
            const r = body.rates[date];
            return { date, rates: { ...r, GBP: 1, AED: r.USD * AED_PER_USD } };
          });
        if (!list.length) throw new Error("empty");
        setDays(list);
      })
      .catch((e) => {
        if (e?.name !== "AbortError") setFailed(true);
      });
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);
  return { days, failed, retry: () => load() };
}

const Coin = ({ c, className }: { c: Currency; className: string }) => (
  <span
    aria-hidden="true"
    className={`grid shrink-0 place-items-center rounded-full font-semibold text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),inset_0_-2px_3px_rgba(0,0,0,0.2)] ${className}`}
    style={{ backgroundColor: c.color }}
  >
    {c.symbol.length > 2 ? c.symbol[0] : c.symbol}
  </span>
);

function Picker({ value, onPick, label }: { value: Currency; onPick: (code: string) => void; label: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${label}: ${value.name}`}
        onClick={() => setOpen((v) => !v)}
        className="flex h-11 items-center gap-2 rounded-full bg-white pl-1.5 pr-3 text-[15px] font-semibold text-zinc-900 shadow-[0_0_0_1px_rgba(0,0,0,0.07),0_1px_3px_rgba(0,0,0,0.08)]"
      >
        <Coin c={value} className="size-8 text-[15px]" />
        {value.code}
        <ChevronDown className={`size-4 text-zinc-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            initial={{ opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="absolute right-0 top-[52px] z-40 m-0 w-[232px] list-none rounded-[22px] bg-white p-1.5 shadow-[0_0_0_1px_rgba(0,0,0,0.07),0_24px_48px_-16px_rgba(0,0,0,0.35)]"
          >
            {CURRENCIES.map((c) => (
              <li key={c.code}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(c.code);
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-[15px] px-2 py-1.5 text-left text-zinc-900 hover:bg-zinc-100"
                >
                  <Coin c={c} className="size-7 text-[13px]" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold leading-4">{c.code}</span>
                    <span className="block truncate text-xs text-zinc-500">{c.name}</span>
                  </span>
                  {c.code === value.code && <Check className="size-4" />}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

export function CurrencyCard() {
  const uid = useId().replace(/:/g, "");
  const still = useReducedMotion();
  const { days, failed, retry } = useRates();
  const [pair, setPair] = useState<[string, string]>(["GBP", "USD"]);
  const [amount, setAmount] = useState("1000");
  const [turns, setTurns] = useState(0);
  const [copied, setCopied] = useState(false);

  const [from, to] = pair.map((code) => CURRENCIES.find((c) => c.code === code)!);
  const points = (days ?? []).map((d) => d.rates[to.code] / d.rates[from.code]);
  const rate = points.length ? points[points.length - 1] : 0;
  const result = (parseFloat(amount) || 0) * rate;
  const change = points.length > 1 ? (rate / points[0] - 1) * 100 : 0;
  const lo = Math.min(...points);
  const hi = Math.max(...points);
  const y = (p: number) => 25 - ((p - lo) / (hi - lo || 1)) * 20;
  const line = points
    .map((p, i) => `${i ? "L" : "M"}${((i / Math.max(points.length - 1, 1)) * 78 + 2).toFixed(1)} ${y(p).toFixed(1)}`)
    .join("");

  useEffect(() => setCopied(false), [amount, pair]);

  const flip = () => {
    setTurns((t) => t + 1);
    setPair([pair[1], pair[0]]);
    if (result > 0) setAmount(result.toFixed(2));
  };
  const choose = (side: 0 | 1) => (code: string) => {
    if (code === pair[1 - side]) return flip();
    setPair(side === 0 ? [code, pair[1]] : [pair[0], code]);
  };
  const copy = () =>
    navigator.clipboard
      ?.writeText(result.toFixed(2))
      .then(() => setCopied(true))
      .catch(() => setCopied(false));

  const spring = still ? { duration: 0 } : ({ type: "spring", duration: 0.5, bounce: 0.14 } as const);

  return (
    <section
      aria-label="Currency converter"
      className="rounded-[34px] bg-white p-3 text-zinc-900 shadow-[0_0_0_1px_rgba(0,0,0,0.06),0_28px_56px_-28px_rgba(0,0,0,0.38)]"
    >
      <div className="relative grid grid-cols-1 gap-1.5 md:grid-cols-2">
        {([0, 1] as const).map((side) => {
          const c = side === 0 ? from : to;
          return (
            <motion.div key={c.code} layout={still ? false : true} transition={spring} className={`relative rounded-[26px] bg-zinc-100 px-5 pb-4 pt-3 ${side === 0 ? "md:pr-9" : "md:pl-9"}`}>
              <p className="m-0 text-[13px] font-medium text-zinc-500">{side === 0 ? "You have" : "You get"}</p>
              <div className="mt-0.5 flex h-[52px] items-center justify-between gap-3">
                {side === 0 ? (
                  <input
                    aria-label={`Amount in ${from.name}`}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0"
                    value={amount}
                    onChange={(e) => {
                      const v = e.target.value.replace(/,/g, "").replace(/[^\d.]/g, "");
                      if (/^\d{0,9}(\.\d{0,2})?$/.test(v)) setAmount(v.replace(/^0+(?=\d)/, ""));
                    }}
                    className="w-full min-w-0 border-0 bg-transparent p-0 text-3xl font-semibold tabular-nums tracking-[-0.045em] outline-none"
                  />
                ) : (
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span
                      key={money(result)}
                      aria-live="polite"
                      initial={{ opacity: 0, y: still ? 0 : 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: still ? 0 : -14 }}
                      className="min-w-0 truncate text-3xl font-semibold tabular-nums tracking-[-0.045em]"
                    >
                      {days ? money(result) : "..."}
                    </motion.span>
                  </AnimatePresence>
                )}
                <Picker label={side === 0 ? "Currency you have" : "Currency you get"} value={c} onPick={choose(side)} />
              </div>
              <p className="m-0 mt-1 text-[13px] text-zinc-500">{c.name}</p>
            </motion.div>
          );
        })}
        <button
          type="button"
          onClick={flip}
          aria-label="Swap the two currencies"
          className="absolute left-1/2 top-1/2 z-20 grid size-[46px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-zinc-900 text-white shadow-[0_0_0_6px_#fff,0_8px_16px_-4px_rgba(0,0,0,0.3)]"
        >
          <motion.span initial={false} animate={{ rotate: turns * 180 }} transition={spring} className="grid md:rotate-90">
            <ArrowUpDown className="size-[19px]" />
          </motion.span>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-1 pt-3 text-[13px]">
        <div className="tabular-nums">
          <p className="m-0 font-medium">{rate ? `1 ${from.code} = ${rate.toPrecision(5)} ${to.code}` : failed ? "Rates load nahi hue" : "Loading rates..."}</p>
          <p className="m-0 mt-0.5 text-zinc-500">
            {days ? `ECB rate, ${days[days.length - 1].date}` : "European Central Bank"}
          </p>
        </div>

        {points.length > 1 && (
          <div className={`flex items-center gap-2.5 ${change >= 0 ? "text-emerald-600" : "text-red-600"}`}>
            <svg viewBox="0 0 88 32" className="h-8 w-[88px] overflow-visible" role="img"
              aria-label={`Rate over 30 days, ${change >= 0 ? "up" : "down"} ${Math.abs(change).toFixed(1)} percent`}>
              <defs>
                <linearGradient id={`${uid}f`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="currentColor" stopOpacity="0.26" />
                  <stop offset="1" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={`${line}V32H2Z`} fill={`url(#${uid}f)`} />
              <motion.path key={pair.join()} d={line} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"
                initial={{ pathLength: still ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.7 }} />
              <circle cx={80} cy={y(rate)} r={2.8} fill="currentColor" />
            </svg>
            <p className="m-0 text-right font-medium tabular-nums">
              {change >= 0 ? "+" : "-"}
              {Math.abs(change).toFixed(1)}%<span className="block font-normal text-zinc-500">30 days</span>
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={failed ? retry : copy}
          disabled={!failed && !result}
          className={`flex h-[50px] w-full items-center justify-center gap-2 rounded-[22px] text-[15px] font-semibold transition-colors disabled:bg-zinc-100 disabled:text-zinc-500 md:w-64 ${copied ? "bg-emerald-600 text-white" : "bg-zinc-900 text-white"}`}
        >
          {failed ? <RotateCcw className="size-4" /> : copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          {failed ? "Try again" : copied ? "Copied" : `Copy ${to.code} amount`}
        </button>
      </div>
    </section>
  );
}
