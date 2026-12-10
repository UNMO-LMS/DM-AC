import { Combobox as Base } from "@base-ui/react/combobox";
import { Check, ChevronsUpDown, X } from "lucide-react";
import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

// Tailwind v3 port, themed with the app's primary color.
const iconButton =
  "flex size-8 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50";

export const Combobox = Base.Root;

export function ComboboxInput({
  label,
  className,
  ...props
}: Omit<Base.Input.Props, "className"> & { label?: ReactNode; className?: string }) {
  const generated = useId();
  const id = props.id ?? generated;
  return (
    <div className={cn("flex w-full flex-col gap-2", className)}>
      {label ? (
        <label htmlFor={id} className="text-sm font-medium text-slate-900">
          {label}
        </label>
      ) : null}
      <Base.InputGroup className="flex h-11 w-full items-center gap-1 rounded-lg border border-slate-200 bg-white pl-3.5 pr-1 transition focus-within:border-primary focus-within:ring-1 focus-within:ring-primary">
        <Base.Input
          {...props}
          id={id}
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
        />
        <Base.Clear aria-label="Clear selection" className={iconButton}>
          <X className="size-3.5" />
        </Base.Clear>
        <Base.Trigger aria-label="Toggle options" className={iconButton}>
          <ChevronsUpDown className="size-4" />
        </Base.Trigger>
      </Base.InputGroup>
    </div>
  );
}

export function ComboboxContent({ children }: { children: ReactNode }) {
  return (
    <Base.Portal>
      <Base.Positioner sideOffset={4} align="start" className="z-[9999] outline-none">
        <Base.Popup className="w-[var(--anchor-width)] max-w-[var(--available-width)] origin-[var(--transform-origin)] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl transition duration-200 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 motion-reduce:transition-none">
          {children}
        </Base.Popup>
      </Base.Positioner>
    </Base.Portal>
  );
}

export function ComboboxList(props: Base.List.Props) {
  return <Base.List className="max-h-64 overflow-y-auto overscroll-contain p-1 empty:p-0" {...props} />;
}

export function ComboboxItem({
  children,
  description,
  ...props
}: Omit<Base.Item.Props, "className"> & { description?: ReactNode }) {
  return (
    <Base.Item
      {...props}
      className="flex cursor-pointer select-none items-start gap-2 rounded-md px-2.5 py-2 text-sm text-slate-900 data-[disabled]:pointer-events-none data-[highlighted]:bg-slate-100 data-[disabled]:opacity-50"
    >
      <span className="flex size-4 shrink-0 items-center justify-center text-primary">
        <Base.ItemIndicator>
          <Check className="size-4" strokeWidth={3} />
        </Base.ItemIndicator>
      </span>
      <span className="flex flex-col">
        <span className="font-medium leading-tight">{children}</span>
        {description ? <span className="text-xs text-slate-500">{description}</span> : null}
      </span>
    </Base.Item>
  );
}

export function ComboboxEmpty(props: Base.Empty.Props) {
  return <Base.Empty className="px-3 py-6 text-center text-sm text-slate-500 empty:hidden" {...props} />;
}