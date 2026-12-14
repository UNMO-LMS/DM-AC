import React from "react";
import { QFieldShell } from "./QField";
import { AnimatedSelect, type AnimatedSelectOption } from "./AnimatedSelect";
import { STATUS_TONE } from "./StatusIcon";

type Option = { value: string; label: string; disabled?: boolean };

type Props = {
  label: React.ReactNode;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  fieldBoxClassName?: string;
  inputClassName?: string;
  labelClassName?: string;
  tierField?: boolean;
  statusPartial?: boolean;
  statusField?: boolean;
  /** Selected value par chevron ki jagah X dikhao (unselect karne ke liye). */
  clearable?: boolean;
  /** change13: open par shimmer (ms). */
  shimmerOnOpenMs?: number;
  error?: string;
  required?: boolean;
};

/** Status dropdown: sirf yeh do rang mein (baqi simple). */
const COLORED_STATUS = new Set(["won", "partially won"]);

const CURRENCY_SYMBOL: Record<string, string> = {
  GBP: "\u00a3",
  EUR: "\u20ac",
  USD: "$",
  CAD: "C$",
  AUD: "A$",
};

function renderOption(value: string, label: string, status: boolean): React.ReactNode {
  if (status) return label;
  if (CURRENCY_SYMBOL[value]) {
    return (
      <span className="q-opt">
        <span className="q-opt__sym">{CURRENCY_SYMBOL[value]}</span>
        {label}
      </span>
    );
  }
  return label;
}

/** Quotation select: shared label / size, great-ui animated dropdown (AnimatedSelect). */
export const QuotationAntSelect: React.FC<Props> = ({
  label,
  value,
  options,
  onChange,
  disabled = false,
  placeholder = "Select",
  statusField = false,
  clearable = false,
  shimmerOnOpenMs = 0,
  required,
  error,
}) => {
  const items = options.filter((o) => o.value !== "" && !o.disabled);
  const searchable = items.length > 6 && !statusField;
  const labelText = typeof label === "string" ? label : undefined;
  const mapped: AnimatedSelectOption[] = items.map((o) => ({
    value: o.value,
    label: o.label,
    render: renderOption(o.value, o.label, statusField),
    tone: statusField
      ? COLORED_STATUS.has(o.value.toLowerCase())
        ? STATUS_TONE[o.value.toLowerCase()]
        : undefined
      : undefined,
    toneAlways: statusField,
  }));

  return (
    <QFieldShell label={label} required={required} error={error} className={statusField ? "q-f--lg" : undefined}>
      <AnimatedSelect
        ariaLabel={labelText ?? "Select"}
        value={value || undefined}
        valueLabel={value || undefined}
        options={mapped}
        placeholder={placeholder}
        disabled={disabled}
        error={Boolean(error)}
        searchable={searchable}
        shimmerOnOpenMs={shimmerOnOpenMs}
        onChange={(v) => onChange(v)}
        onClear={clearable && value ? () => onChange("") : undefined}
      />
    </QFieldShell>
  );
};
