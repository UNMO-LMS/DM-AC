import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { boardPath } from "../../lib/embedBoard";

const PAGES: [string, string][] = [
  ["Dashboard", "/dashboard"],
  ["Customers", "/customers/list"],
  ["Vendors", "/vendors/list"],
  ["Quotations", "/quotations/list"],
  ["Sales Orders", "/sales-orders/list"],
  ["Invoices", "/invoices/list"],
  ["Purchase Orders", "/purchase-orders/list"],
  ["RFQs", "/rfqs"],
  ["Goods Received", "/goods-received"],
  ["Purchase Planning", "/purchase-planning"],
  ["Contracts", "/contracts"],
  ["Estimation", "/estimation"],
  ["Jobs", "/jobs"],
  ["Scheduling", "/scheduling"],
  ["Live Scheduling", "/scheduling/live"],
  ["Calendar", "/calendar"],
  ["Quality Control", "/quality-control"],
  ["Items", "/items"],
  ["Inventory", "/inventory"],
  ["Employees", "/employees"],
  ["Team", "/team"],
  ["Logbook", "/logbook"],
  ["Chat", "/chat"],
  ["Notifications", "/notifications"],
  ["New Customer", "/customers/add"],
  ["New Vendor", "/vendors/add"],
  ["New Quotation", "/quotations/add"],
  ["New Sales Order", "/sales-orders/add"],
  ["New Purchase Order", "/purchase-orders/add"],
  ["New Item", "/items/add"],
];

// "+" next to the tabs: open any app page as a new card.
export function ExtensionAddPage({ onOpen }: { onOpen: (path: string) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", outside, true);
    return () => window.removeEventListener("pointerdown", outside, true);
  }, [open]);

  const text = query.trim();
  const matches = PAGES.filter(([name, path]) => `${name} ${path}`.toLowerCase().includes(text.toLowerCase()));
  // A typed or pasted address, e.g. /jobs/edit/7 or a full link.
  const custom = /^(\/|https?:)/.test(text) ? boardPath(text) : null;

  const pick = (path: string) => {
    setOpen(false);
    setQuery("");
    onOpen(path);
  };

  return (
    <div
      ref={root}
      className="xc-add"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        setOpen(false);
      }}
    >
      <button type="button" className="xc-add__button" title="Open a page" aria-label="Open a page" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <Plus size={18} />
      </button>
      {open ? (
        <div className="xc-add__menu">
          <input
            autoFocus
            value={query}
            placeholder="Search page or paste /path"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              const first = custom ?? matches[0]?.[1];
              if (first) pick(first);
            }}
          />
          <div className="xc-add__list">
            {custom ? (
              <button type="button" onClick={() => pick(custom)}>
                <span>Open address</span>
                <small>{custom}</small>
              </button>
            ) : null}
            {matches.map(([name, path]) => (
              <button type="button" key={path} onClick={() => pick(path)}>
                <span>{name}</span>
                <small>{path}</small>
              </button>
            ))}
            {!custom && !matches.length ? <p>No page found</p> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
