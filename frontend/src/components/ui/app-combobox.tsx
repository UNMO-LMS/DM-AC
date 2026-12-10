import { Combobox as Base } from "@base-ui/react/combobox";
import { Check, ChevronDown } from "lucide-react";
import { motion } from "motion/react";
import React, { useId, useState } from "react";
import { cn } from "@/lib/utils";

export type ComboOption = { value: string; label: string; node?: React.ReactNode; disabled?: boolean };

type Props = {
  value: string;
  options: ComboOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  searchable?: boolean;
  "aria-label"?: string;
  title?: string;
  id?: string;
};

export function AppCombobox({ value, options, onChange, placeholder = "Select", className, searchable, ...rest }: Props) {
  const highlightId = useId();
  const [active, setActive] = useState<string>();
  const selected = options.find((o) => o.value === value) ?? null;
  const showSearch = searchable ?? options.length > 4;

  return (
    <Base.Root<ComboOption>
      items={options}
      value={selected}
      onValueChange={(o) => o && onChange(o.value)}
      onItemHighlighted={(o) => setActive(o?.value)}
      isItemEqualToValue={(a, b) => a.value === b.value}
      itemToStringLabel={(o) => o.label}
      disabled={rest.disabled}
    >
      <Base.Trigger {...rest} className={cn("group flex items-center justify-between gap-2 text-left outline-none disabled:cursor-not-allowed disabled:opacity-60", className)}>
        <span className="min-w-0 flex-1 truncate">
          {selected ? (selected.node ?? selected.label) : <span className="text-slate-400">{placeholder}</span>}
        </span>
        <ChevronDown className="size-3.5 shrink-0 text-slate-400 transition-transform duration-200 group-data-[popup-open]:rotate-180" />
      </Base.Trigger>
      <Base.Portal>
        <Base.Positioner sideOffset={4} align="start" className="z-[100000] outline-none">
          <Base.Popup className="min-w-[max(var(--anchor-width),160px)] max-w-[var(--available-width)] origin-[var(--transform-origin)] overflow-hidden rounded-lg border border-slate-200 bg-white text-xs text-slate-900 shadow-xl transition duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 motion-reduce:transition-none">
            {showSearch ? (
              <Base.Input placeholder="Search..." className="w-full border-b border-slate-100 px-3 py-2 outline-none placeholder:text-slate-400" />
            ) : null}
            <Base.Empty className="px-3 py-4 text-center text-slate-500 empty:hidden">No results found.</Base.Empty>
            <Base.List className="app-scroll max-h-60 overflow-y-auto overscroll-contain p-1 empty:p-0">
              {(o: ComboOption) => (
                <Base.Item key={o.value} value={o} disabled={o.disabled} className="relative flex cursor-pointer select-none items-center gap-2 rounded-md px-2.5 py-2 data-[disabled]:pointer-events-none data-[disabled]:opacity-50">
                  {active === o.value ? (
                    <motion.span layoutId={highlightId} className="absolute inset-0 rounded-md bg-slate-100" transition={{ type: "spring", stiffness: 460, damping: 40 }} />
                  ) : null}
                  <span className="relative flex-1">{o.node ?? o.label}</span>
                  <span className="relative flex size-3.5 items-center justify-center text-primary">
                    <Base.ItemIndicator render={<motion.span initial={{ scale: 0.5, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} />}>
                      <Check className="size-3.5" strokeWidth={3} />
                    </Base.ItemIndicator>
                  </span>
                </Base.Item>
              )}
            </Base.List>
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}

function textOf(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

function readOptions(children: React.ReactNode): ComboOption[] {
  return React.Children.toArray(children).flatMap((child) => {
    if (!React.isValidElement<React.OptionHTMLAttributes<HTMLOptionElement>>(child)) return [];
    if (child.type !== "option") return readOptions(child.props.children);
    const label = textOf(child.props.children);
    return [{ value: String(child.props.value ?? label), label, disabled: child.props.disabled }];
  });
}

type AppSelectProps = {
  value?: string | number | readonly string[];
  onChange?: (e: { target: { value: string } }) => void;
  onClick?: (e: React.MouseEvent) => void;
  children?: React.ReactNode;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  title?: string;
  id?: string;
};

/** Drop-in replacement for a controlled native <select> with <option> children. */
export function AppSelect({ value, onChange, onClick, children, ...rest }: AppSelectProps) {
  return (
    <span className="contents" onClick={onClick}>
      <AppCombobox {...rest} value={String(value ?? "")} options={readOptions(children)} onChange={(v) => onChange?.({ target: { value: v } })} />
    </span>
  );
}