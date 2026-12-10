import React from "react";
import { QFieldShell } from "./QField";
import { AnimatedSelect, type AnimatedSelectOption } from "./AnimatedSelect";
import { DEFAULT_STATUS_TONE, STATUS_TONE, StatusIcon } from "./StatusIcon";
import { StatusMorphPicker } from "./StatusMorphPicker";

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
  error?: string;
};

const PRIORITY_COLOR: Record<string, string> = {
  Low: "green",
  Medium: "gold",
  High: "volcano",
  Urgent: "red",
};

const CURRENCY_SYMBOL: Record<string, string> = {
  GBP: "\u00a3",
  EUR: "\u20ac",
  USD: "$",
  CAD: "C$",
  AUD: "A$",
};

function renderOption(value: string, label: string, status: boolean): React.ReactNode {
  if (status) {
    return (
      <span className="q-st">
        <StatusIcon status={value} />
        {label}
      </span>
    );
  }
  if (PRIORITY_COLOR[value]) {
    return (
      <span className="q-st">
        <StatusIcon status={value} />
        {label}
      </span>
    );
  }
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
  error,
}) => {
  const items = options.filter((o) => o.value !== "" && !o.disabled);
  const searchable = items.length > 6 && !statusField;
  if (statusField) {
    return (
      <StatusMorphPicker label={label} value={value} options={items} onChange={onChange} disabled={disabled} error={error} />
    );
  }
  const labelText = typeof label === "string" ? label : undefined;
  const mapped: AnimatedSelectOption[] = items.map((o) => ({
    value: o.value,
    label: o.label,
    render: renderOption(o.value, o.label, statusField),
    tone:
      statusField || PRIORITY_COLOR[o.value]
        ? (STATUS_TONE[o.value.toLowerCase()] ?? DEFAULT_STATUS_TONE)
        : undefined,
  }));

  return (
    <QFieldShell label={label} error={error} className={statusField ? "q-f--lg" : undefined}>
      <AnimatedSelect
        ariaLabel={labelText ?? "Select"}
        value={value || undefined}
        options={mapped}
        placeholder={placeholder}
        disabled={disabled}
        error={Boolean(error)}
        searchable={searchable}
        onChange={(v) => onChange(v)}
      />
    </QFieldShell>
  );
};
