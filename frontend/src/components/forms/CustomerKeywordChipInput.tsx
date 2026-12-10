import { useState } from "react";

const MIN_LEN = 2;

/** Comma-separated keywords in `customers.industry` (each chip is one phrase, spaces allowed). */
export function parseCustomerKeywordChips(raw: string | null | undefined): string[] {
  if (!raw?.trim()) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,;]+/)) {
    const kw = part.trim();
    if (kw.length < MIN_LEN) continue;
    const key = kw.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(kw);
  }
  return out;
}

export function serializeCustomerKeywordChips(keywords: string[]): string {
  return keywords
    .map((k) => k.trim())
    .filter((k) => k.length >= MIN_LEN)
    .filter((k, i, list) => list.findIndex((x) => x.toLowerCase() === k.toLowerCase()) === i)
    .join(", ");
}

interface Props {
  value: string;
  onChange: (industry: string) => void;
  disabled?: boolean;
}

export function CustomerKeywordChipInput({ value, onChange, disabled = false }: Props) {
  const [input, setInput] = useState("");
  const chips = parseCustomerKeywordChips(value);

  const addChip = (label: string) => {
    const kw = label.trim();
    if (kw.length < MIN_LEN) return;
    if (chips.some((c) => c.toLowerCase() === kw.toLowerCase())) {
      setInput("");
      return;
    }
    onChange(serializeCustomerKeywordChips([...chips, kw]));
    setInput("");
  };

  const removeChip = (index: number) => {
    const next = chips.filter((_, i) => i !== index);
    onChange(serializeCustomerKeywordChips(next));
  };

  return (
    <div
      className={[
        "border border-gray-200 rounded-lg p-3 transition-shadow",
        disabled ? "bg-gray-50 opacity-70" : "focus-within:border-[#A00000] focus-within:ring-4 focus-within:ring-[#A00000]/20",
      ].join(" ")}
    >
      <div className="flex flex-wrap gap-2 mb-2">
        {chips.map((chip, index) => (
          <span
            key={`${chip}-${index}`}
            className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#FFF1F2] text-[#A00000]"
          >
            {chip}
            {!disabled && (
              <button
                type="button"
                onClick={() => removeChip(index)}
                className="hover:opacity-70"
                aria-label={`Remove ${chip}`}
              >
                ×
              </button>
            )}
          </span>
        ))}
      </div>
      <input
        value={input}
        disabled={disabled}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            addChip(input);
          }
        }}
        placeholder="Type a word or phrase, e.g. Steel — press Enter"
        className="w-full text-sm focus:outline-none disabled:bg-transparent"
      />
    </div>
  );
}
