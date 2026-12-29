import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, PackageSearch } from "lucide-react";
import type { CatalogItem } from "../../types/item.types";
import "./reorderGate.css";

// Design: Release Gate / Feature Rollout (21st.dev). Slider = minimum stock ka kitna %
const KEY = "ampra.dashboard.reorderLevel";
const clamp = (n: number) => (Number.isFinite(n) ? Math.max(1, Math.min(100, Math.round(n))) : 100);
const fmt = (n: number) => n.toLocaleString("en-GB");

const onHandOf = (i: CatalogItem) => Number(i.inventory?.quantityOnHand ?? 0);
const minOf = (i: CatalogItem) => Number(i.minStockOnHand ?? i.minimum_stock_level ?? 0);
const nameOf = (i: CatalogItem) => i.itemName || i.itemTitle || i.itemId || "Item";

function savedLevel() {
  try {
    return clamp(Number(localStorage.getItem(KEY) ?? 100));
  } catch {
    return 100;
  }
}

export function ReorderGateCard({ items, failed }: { items: CatalogItem[] | null; failed: boolean }) {
  const [level, setLevel] = useState(savedLevel);
  const [draft, setDraft] = useState(level);
  const [copied, setCopied] = useState(false);
  const dirty = draft !== level;

  const tracked = (items ?? []).filter((i) => minOf(i) > 0);
  const matches = tracked
    .filter((i) => onHandOf(i) <= 0 || onHandOf(i) < (minOf(i) * draft) / 100)
    .sort((a, b) => onHandOf(a) / minOf(a) - onHandOf(b) / minOf(b) || minOf(b) - minOf(a));

  const preview = (value: number) => {
    setDraft(value);
    setCopied(false);
  };
  const apply = () => {
    setLevel(draft);
    try {
      localStorage.setItem(KEY, String(draft));
    } catch {
      /* storage blocked */
    }
  };
  const copy = () =>
    navigator.clipboard
      ?.writeText(matches.map((i) => `${i.itemId || ""}\t${nameOf(i)}\t${onHandOf(i)}\t${minOf(i)}`).join("\n"))
      .then(() => setCopied(true))
      .catch(() => setCopied(false));

  return (
    <section className="rg-gate" aria-label="Reorder level" aria-busy={!items && !failed}>
      <div className="rg-header">
        <span className="rg-icon">
          <PackageSearch size={16} />
        </span>
        <strong>Reorder gate</strong>
        {dirty ? (
          <span className="rg-badge">Draft</span>
        ) : (
          <button type="button" className="rg-copy" onClick={copy} disabled={!matches.length}>
            {copied ? <Check size={12} /> : <Copy size={12} />}
            {copied ? "Copied" : "Copy list"}
          </button>
        )}
      </div>

      <div className="rg-stats" aria-live="polite" aria-atomic="true">
        <div className="rg-rate">
          {draft}
          <span>%</span>
        </div>
        <div className="rg-users">
          <span>{items ? `${fmt(matches.length)} items` : failed ? "Load nahi hua" : "Loading..."}</span>
          <small>{dirty ? `Saved at ${level}%` : `of ${fmt(tracked.length)} tracked, minimum ke ${draft}% se neeche`}</small>
        </div>
      </div>

      <div className="rg-area">
        <div className="rg-meter" aria-hidden="true">
          {Array.from({ length: 50 }, (_, n) => (
            <i key={n}>
              <b
                style={{
                  opacity: Math.max(0, Math.min(1, (draft - n * 2) / 2)),
                  filter: `hue-rotate(${(n - 20) * -0.64}deg) brightness(${0.73 + Math.min(1, (n * 2 + 2) / draft) * 0.34})`,
                }}
              />
            </i>
          ))}
        </div>
        <span className="rg-tick" style={{ left: `${draft}%` }} />
        <input
          type="range"
          aria-label="Percentage of minimum stock"
          aria-valuetext={`${draft}%, ${matches.length} items`}
          min={1}
          max={100}
          value={draft}
          onChange={(e) => preview(e.currentTarget.valueAsNumber)}
          onKeyDown={(e) => {
            if (e.key === "Escape") preview(level);
            if (e.key === "Enter" && dirty) apply();
          }}
        />
      </div>

      {dirty ? (
        <div className="rg-footer">
          <button type="button" onClick={() => preview(level)}>Reset</button>
          <button type="button" className="rg-apply" onClick={apply}>Apply {draft}%</button>
        </div>
      ) : (
        <div className="rg-footer" role="group" aria-label="Level presets">
          {[10, 25, 50, 100].map((value) => (
            <button type="button" key={value} aria-pressed={value === level} onClick={() => preview(value)}>
              {value}%
            </button>
          ))}
        </div>
      )}

      {matches.length > 0 && (
        <ul className="rg-list">
          {matches.slice(0, 6).map((i) => (
            <li key={i.id}>
              <Link to={`/items/view/${i.id}?from=inventory`}>
                <span>{nameOf(i)}</span>
                <small>{fmt(onHandOf(i))} / {fmt(minOf(i))}</small>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
