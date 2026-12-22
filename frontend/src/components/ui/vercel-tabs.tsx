import React from "react";
import { cn } from "../../lib/utils";

interface Tab {
  id: string;
  label: string;
}

interface TabsProps extends React.HTMLAttributes<HTMLDivElement> {
  tabs: Tab[];
  activeTab: string;
  onTabChange?: (tabId: string) => void;
}

type Box = { left: number; width: number };

export function Tabs({ className, tabs, activeTab, onTabChange, ...props }: TabsProps) {
  const [hovered, setHovered] = React.useState<number | null>(null);
  const [hoverBox, setHoverBox] = React.useState<Box>({ left: 0, width: 0 });
  const [activeBox, setActiveBox] = React.useState<Box>({ left: 0, width: 0 });
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndex = tabs.findIndex((t) => t.id === activeTab);

  // Re-measure when the tab changes, the tab list changes or a tab resizes (font load, zoom).
  React.useLayoutEffect(() => {
    const measure = () => {
      const el = refs.current[activeIndex];
      if (el) setActiveBox({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    const observer = new ResizeObserver(measure);
    refs.current.forEach((el) => el && observer.observe(el));
    return () => observer.disconnect();
  }, [activeIndex, tabs]);

  return (
    <div className={cn("w-full overflow-x-auto [scrollbar-width:none]", className)} {...props}>
      <div className="relative w-max min-w-full pb-1.5">
        <div
          aria-hidden
          className="absolute top-0 h-[30px] rounded-[6px] bg-[#0e0f1114] transition-all duration-300 ease-out"
          style={{ ...hoverBox, opacity: hovered === null ? 0 : 1 }}
        />
        <div
          aria-hidden
          className="absolute bottom-0 h-[2px] bg-[#0e0f11] transition-all duration-300 ease-out"
          style={activeBox}
        />
        <nav className="relative flex items-center space-x-[6px]">
          {tabs.map((tab, index) => (
            <button
              key={tab.id}
              type="button"
              ref={(el) => {
                refs.current[index] = el;
              }}
              aria-current={index === activeIndex ? "page" : undefined}
              onMouseEnter={(e) => {
                setHoverBox({ left: e.currentTarget.offsetLeft, width: e.currentTarget.offsetWidth });
                setHovered(index);
              }}
              onMouseLeave={() => setHovered(null)}
              onClick={() => onTabChange?.(tab.id)}
              className={cn(
                "h-[30px] whitespace-nowrap rounded-[6px] px-3 text-sm font-medium leading-5 transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#A00000]",
                index === activeIndex
                  ? "text-[#0e0e10]"
                  : "text-[#0e0f1199]",
              )}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
