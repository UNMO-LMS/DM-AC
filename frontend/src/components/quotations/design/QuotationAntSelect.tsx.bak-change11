import React from "react";
import { Tag } from "antd";
import { QFieldShell } from "./QField";
import { AnimatedSelect, type AnimatedSelectOption } from "./AnimatedSelect";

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

const STATUS_DOT: Record<string, string> = {
  draft: "#F59E0B",
  ready: "#0EA5E9",
  pending: "#F97316",
  sent: "#3B82F6",
  issued: "#3B82F6",
  ordered: "#6366F1",
  "in progress": "#0EA5E9",
  approved: "#16A34A",
  won: "#16A34A",
  "partially won": "#F19B13",
  completed: "#15803D",
  rejected: "#DC2626",
  lost: "#DC2626",
  cancelled: "#DC2626",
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
      <span className="q-opt">
        <span
          className="q-opt__dot"
          style={{ background: STATUS_DOT[value.toLowerCase()] ?? "#94A3B8" }}
        />
        {label}
      </span>
    );
  }
  if (PRIORITY_COLOR[value]) return <Tag color={PRIORITY_COLOR[value]}>{label}</Tag>;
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
  const labelText = typeof label === "string" ? label : undefined;
  const mapped: AnimatedSelectOption[] = items.map((o) => ({
    value: o.value,
    label: o.label,
    render: renderOption(o.value, o.label, statusField),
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
