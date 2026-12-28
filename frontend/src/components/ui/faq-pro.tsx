"use client";

import { ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import * as React from "react";

import { PillSearch } from "@/components/ui/pill-search";
import { cn } from "@/lib/utils";

const PANEL_EASE = [0.16, 1, 0.3, 1] as const;
const EXPAND_SPRING = { type: "spring" as const, stiffness: 150, damping: 26, mass: 1.05 };
const COLLAPSE_SPRING = { type: "spring" as const, stiffness: 190, damping: 30, mass: 1.1 };

export type FaqProItem = {
  id: string;
  question: string;
  answer: string;
};

export type FaqProProps = {
  className?: string;
  defaultOpenFirst?: boolean;
  items: FaqProItem[];
  searchPlaceholder?: string;
};

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function highlightText(text: string, query: string) {
  const q = query.trim();
  if (!q) return text;

  return text.split(new RegExp(`(${escapeRegExp(q)})`, "gi")).map((part, index) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark className="rounded-sm bg-amber-200/90 px-0.5 text-slate-900" key={index}>
        {part}
      </mark>
    ) : (
      <React.Fragment key={index}>{part}</React.Fragment>
    ),
  );
}

function getDefaultOpenId(items: FaqProItem[], defaultOpenFirst: boolean) {
  return defaultOpenFirst && items[0] ? items[0].id : null;
}

type FaqProRowProps = {
  isOpen: boolean;
  item: FaqProItem;
  onToggle: () => void;
  panelId: string;
  query: string;
  triggerId: string;
};

function FaqProRow({ isOpen, item, onToggle, panelId, query, triggerId }: FaqProRowProps) {
  return (
    <div className="overflow-hidden rounded-2xl bg-slate-100/80">
      <button
        aria-controls={panelId}
        aria-expanded={isOpen}
        className="flex w-full items-start justify-between gap-4 px-5 py-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900/20"
        id={triggerId}
        onClick={onToggle}
        type="button"
      >
        <span className="text-[15px] font-medium leading-6 tracking-[-0.02em] text-slate-900">
          {highlightText(item.question, query)}
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            "mt-0.5 size-4 shrink-0 text-slate-500 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]",
            isOpen && "rotate-180",
          )}
        />
      </button>

      <motion.div
        animate={{ height: isOpen ? "auto" : 0 }}
        aria-labelledby={triggerId}
        className="overflow-hidden"
        id={panelId}
        initial={false}
        role="region"
        transition={{ height: isOpen ? EXPAND_SPRING : COLLAPSE_SPRING }}
      >
        <motion.div
          animate={{ opacity: isOpen ? 1 : 0, y: isOpen ? 0 : -6 }}
          aria-hidden={!isOpen}
          className="px-5 pb-5 text-[14px] leading-6 text-slate-500"
          inert={isOpen ? undefined : true}
          initial={false}
          transition={{
            opacity: { duration: isOpen ? 0.38 : 0.2, ease: PANEL_EASE, delay: isOpen ? 0.06 : 0 },
            y: isOpen ? EXPAND_SPRING : COLLAPSE_SPRING,
          }}
        >
          {highlightText(item.answer, query)}
        </motion.div>
      </motion.div>
    </div>
  );
}

function FaqPro({ className, defaultOpenFirst = false, items, searchPlaceholder = "Search FAQs..." }: FaqProProps) {
  const listId = React.useId();
  const wasSearchingRef = React.useRef(false);

  const [query, setQuery] = React.useState("");
  const [openId, setOpenId] = React.useState<string | null>(() => getDefaultOpenId(items, defaultOpenFirst));

  const isSearching = query.trim().length > 0;

  const visibleItems = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((i) => i.question.toLowerCase().includes(q) || i.answer.toLowerCase().includes(q));
  }, [items, query]);

  React.useEffect(() => {
    if (isSearching) {
      wasSearchingRef.current = true;
      setOpenId((current) =>
        current && visibleItems.some((i) => i.id === current) ? current : (visibleItems[0]?.id ?? null),
      );
      return;
    }
    if (wasSearchingRef.current) {
      wasSearchingRef.current = false;
      setOpenId(getDefaultOpenId(items, defaultOpenFirst));
    }
  }, [defaultOpenFirst, isSearching, items, visibleItems]);

  React.useEffect(() => {
    setOpenId((current) => (current && items.some((i) => i.id === current) ? current : null));
  }, [items]);

  return (
    <div className={cn("mx-auto flex w-full max-w-2xl flex-col gap-3", className)}>
      <PillSearch
        label={searchPlaceholder}
        placeholder={searchPlaceholder}
        value={query}
        onChange={setQuery}
        inputClassName="h-12 text-[15px]"
      />

      <div className="flex flex-col gap-2.5">
        <AnimatePresence initial={false} mode="popLayout">
          {visibleItems.length > 0 ? (
            visibleItems.map((item) => (
              <motion.div
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                initial={{ opacity: 0, y: 4 }}
                key={item.id}
                layout="position"
                transition={{ duration: 0.2, ease: PANEL_EASE }}
              >
                <FaqProRow
                  isOpen={openId === item.id}
                  item={item}
                  onToggle={() => setOpenId((current) => (current === item.id ? null : item.id))}
                  panelId={`${listId}-${item.id}-panel`}
                  query={query}
                  triggerId={`${listId}-${item.id}-trigger`}
                />
              </motion.div>
            ))
          ) : (
            <motion.p
              animate={{ opacity: 1 }}
              className="px-2 py-8 text-center text-[14px] text-slate-500"
              initial={{ opacity: 0 }}
              key="empty"
            >
              No FAQs match your search.
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
FaqPro.displayName = "FaqPro";

export { FaqPro };
