import { Search, X } from "lucide-react";

import { cn } from "@/lib/utils";

type PillSearchProps = {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
};

export function PillSearch({ value, onChange, label, placeholder = "Search...", className, inputClassName }: PillSearchProps) {
  return (
    <div className={cn("relative min-w-0", className)}>
      <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
      <input
        aria-label={label}
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "block h-9 w-full appearance-none rounded-full border border-solid border-slate-200 bg-white pl-10 pr-10 text-sm font-normal leading-5 text-slate-900 outline-none transition-colors",
          "placeholder:text-slate-500 hover:border-slate-300 focus:border-[#A00000] focus:ring-2 focus:ring-[#A00000]/15",
          "[&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none",
          inputClassName,
        )}
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange("")}
          className="absolute right-1.5 top-1/2 inline-flex size-6 -translate-y-1/2 items-center justify-center !rounded-full border-0 bg-transparent p-0 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X aria-hidden className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}
