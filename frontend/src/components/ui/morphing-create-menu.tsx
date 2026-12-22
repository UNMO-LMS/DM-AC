import { useEffect, useRef, useState, type ElementType, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useMotionTemplate, useMotionValue, useReducedMotion } from "framer-motion";
import { Plus, X } from "lucide-react";
import Orb from "@/components/ui/orb";

export type CreateMenuItem = { title: string; url?: string; icon?: ElementType };

const PILL_BG = "linear-gradient(180deg, #3e3f49 0%, #363740 100%)";
const EDGE = "inset 0 1px 0 rgba(255,255,255,0.14), inset 0 0 0 1px rgba(255,255,255,0.05)";

export function MorphingCreateMenu({ items, triggerLabel = "Quick Navigation" }: { items: CreateMenuItem[]; triggerLabel?: string }) {
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [open, setOpen] = useState(false);
  const [activeUrl, setActiveUrl] = useState<string | null>(null);
  const [hovered, setHovered] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const tileRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sheen = useMotionTemplate`radial-gradient(180px circle at ${x}px ${y}px, rgba(255,255,255,0.08), transparent 72%)`;

  const morph = reduced ? { duration: 0.01 } : { type: "spring" as const, stiffness: 360, damping: 25, mass: 0.88 };
  const glide = reduced ? { duration: 0.01 } : { type: "spring" as const, stiffness: 460, damping: 34, mass: 0.72 };
  const rows = Math.max(1, Math.ceil(items.length / 3));
  const cardHeight = 52 + 24 + 24 + rows * 80 + (rows - 1) * 6;
  const pill = { width: rect?.width ?? 184, height: rect?.height ?? 48, borderRadius: 12 };

  const close = () => {
    setOpen(false);
    setActiveUrl(null);
    setHovered(false);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      close();
      triggerRef.current?.focus();
    };
    const onDown = (e: PointerEvent) => {
      if (!cardRef.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const onTileKey = (e: ReactKeyboardEvent, i: number) => {
    const step = ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 } as Record<string, number>)[e.key];
    if (!step) return;
    e.preventDefault();
    tileRefs.current[(i + step + items.length) % items.length]?.focus();
  };

  if (items.length === 0) return null;

  return (
    <div className="sb-item relative px-4">
      <motion.button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-label={triggerLabel}
        whileTap={reduced ? undefined : { scale: 0.97 }}
        onClick={() => {
          setRect(triggerRef.current?.getBoundingClientRect() ?? null);
          setOpen(true);
        }}
        className="sb-content flex w-full items-center rounded-[7px] border border-transparent px-4 py-[3px] text-[15px] font-medium text-white"
        style={{ opacity: open ? 0 : 1, transition: open ? "none" : "opacity 0.3s ease 0.3s" }}
      >
        <span className="-mx-1.5 flex h-9 w-9 shrink-0 items-center justify-center">
          <Orb variant="pulse" size={32} color="#ffffff" />
        </span>
        <span className="sb-fade ml-4 flex-1 whitespace-nowrap text-left tracking-wide">{triggerLabel}</span>
      </motion.button>

      {createPortal(
        <AnimatePresence>
          {open && rect && (
            <motion.div
              ref={cardRef}
              initial={pill}
              animate={{ width: 360, height: cardHeight, borderRadius: 22 }}
              exit={{ ...pill, opacity: 0, transition: { duration: reduced ? 0 : 0.6, ease: "easeInOut" } }}
              transition={morph}
              className="fixed z-[600] flex max-w-[calc(100vw-2rem)] select-none flex-col overflow-hidden text-[#f5f5f8]"
              style={{
                left: rect.left,
                top: Math.max(8, Math.min(rect.top, window.innerHeight - cardHeight - 8)),
                background: PILL_BG,
                boxShadow: `${EDGE}, 0 18px 40px -14px rgba(18,19,28,0.42), 0 6px 16px -6px rgba(18,19,28,0.24)`,
              }}
            >
              <div className="flex h-[52px] shrink-0 items-center justify-between pl-5 pr-4">
                <span className="inline-flex items-center gap-2 whitespace-nowrap text-[17px] font-medium tracking-[-0.015em]">
                  <Plus className="h-[17px] w-[17px]" strokeWidth={1.85} />
                  {triggerLabel}
                </span>
                <motion.button
                  type="button"
                  aria-label="Close quick navigation"
                  onClick={close}
                  initial={{ opacity: 0, scale: 0.72 }}
                  animate={{ opacity: 1, scale: 1 }}
                  whileTap={{ scale: 0.88 }}
                  className="group flex h-7 w-7 items-center justify-center rounded-full bg-[#4d4d5a] text-[#d6d6e2] hover:bg-[#5c5c6b] hover:text-white"
                >
                  <X className="h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-90" />
                </motion.button>
              </div>

              <motion.div
                initial={{ opacity: 0, y: reduced ? 0 : 12, scale: reduced ? 1 : 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={morph}
                onPointerEnter={() => setHovered(true)}
                onPointerLeave={() => {
                  setHovered(false);
                  setActiveUrl(null);
                }}
                onPointerMove={(e) => {
                  const box = e.currentTarget.getBoundingClientRect();
                  x.set(e.clientX - box.left);
                  y.set(e.clientY - box.top);
                }}
                className="relative flex-1 overflow-hidden rounded-[22px] p-3 text-[#e4e4ee]"
                style={{
                  background: "linear-gradient(180deg, #50505d 0%, #484854 100%)",
                  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.14), 0 -4px 14px -6px rgba(10,11,16,0.36)",
                }}
              >
                <motion.div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{ background: sheen }}
                  animate={{ opacity: hovered && !reduced ? 1 : 0 }}
                />
                <p className="relative mb-2 h-4 px-1 text-[12px] leading-4 text-white/60">Create new</p>
                <div role="menu" aria-label="Create new" className="relative grid grid-cols-3 gap-1.5">
                  {items.map((item, i) => {
                    const Icon = item.icon ?? Plus;
                    const url = item.url ?? "";
                    return (
                      <motion.button
                        key={item.title}
                        ref={(el: HTMLButtonElement | null) => {
                          tileRefs.current[i] = el;
                        }}
                        type="button"
                        role="menuitem"
                        initial={{ opacity: 0, y: reduced ? 0 : 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2, delay: reduced ? 0 : 0.03 + i * 0.022 }}
                        whileTap={{ scale: 0.95 }}
                        onPointerEnter={() => setActiveUrl(url)}
                        onFocus={() => setActiveUrl(url)}
                        onKeyDown={(e) => onTileKey(e, i)}
                        onClick={() => {
                          close();
                          if (url.startsWith("/calendar") && window.location.pathname.endsWith("/calendar")) {
                            window.dispatchEvent(new CustomEvent("mrp:open-create-event"));
                          } else {
                            navigate(url);
                          }
                        }}
                        className="relative flex h-20 [&:last-child:nth-child(3n+1)]:col-start-2 cursor-pointer flex-col items-center justify-center gap-2 rounded-[14px] px-1 text-center"
                      >
                        {activeUrl === url && (
                          <motion.span
                            layoutId="quick-action-tile"
                            transition={glide}
                            className="pointer-events-none absolute inset-0 rounded-[14px] bg-[#3f404c]"
                            style={{ boxShadow: "inset 0 1px 2px rgba(0,0,0,0.22), inset 0 -1px 0 rgba(255,255,255,0.06)" }}
                          />
                        )}
                        <Icon className="relative h-[23px] w-[23px]" strokeWidth={1.65} />
                        <span className="relative text-[12px] leading-tight">{item.title}</span>
                      </motion.button>
                    );
                  })}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}

export default MorphingCreateMenu;