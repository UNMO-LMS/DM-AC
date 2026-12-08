import React from "react";
import { ConfigProvider, Select, Tag } from "antd";
import {
  getQuotationFieldFillClass,
  getQuotationStatusFieldBoxClass,
  getQuotationStatusValueClass,
} from "../quotationFieldUtils";
import "./select.css";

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
};

const STATUS_DOT: Record<string, string> = {
  draft: "#F59E0B",
  ready: "#0EA5E9",
  pending: "#F97316",
  sent: "#3B82F6",
  approved: "#16A34A",
  won: "#16A34A",
  "partially won": "#F19B13",
  completed: "#15803D",
  rejected: "#DC2626",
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

function renderOption(value: string, label: string, status: boolean) {
  if (status) {
    return (
      <span className="flex items-center gap-2">
        <span
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ background: STATUS_DOT[value.toLowerCase()] ?? "#94A3B8" }}
        />
        {label}
      </span>
    );
  }
  if (PRIORITY_COLOR[value]) {
    return <Tag color={PRIORITY_COLOR[value]}>{label}</Tag>;
  }
  if (CURRENCY_SYMBOL[value]) {
    return (
      <span className="flex items-center gap-2">
        <span className="inline-block w-6 text-slate-500">{CURRENCY_SYMBOL[value]}</span>
        {label}
      </span>
    );
  }
  return label;
}

export const QuotationAntSelect: React.FC<Props> = ({
  label,
  value,
  options,
  onChange,
  disabled = false,
  fieldBoxClassName = "",
  inputClassName = "",
  labelClassName = "",
  tierField = false,
  statusPartial = false,
  statusField = false,
}) => {
  const items = options.filter((o) => o.value !== "" && !o.disabled);
  const fill = getQuotationFieldFillClass(value, { tier: tierField });
  const statusBox = statusField
    ? getQuotationStatusFieldBoxClass(value) || (statusPartial ? "q-field-box--status" : "")
    : "";
  const valueClass = statusField ? getQuotationStatusValueClass(value) : "";
  const searchable = items.length > 4 && !statusField;

  return (
    <div
      className={`q-field-box q-ant-field relative ${fill} ${statusBox} ${
        disabled ? "q-field-box--readonly" : ""
      } ${fieldBoxClassName}`}
    >
      <span className={`q-field-label q-ant-field__label ${labelClassName}`}>{label}</span>
      <ConfigProvider
        theme={{
          token: { zIndexPopupBase: 100000, controlItemBgActive: "#FDF0F0", controlItemBgActiveHover: "#FBE4E4" },
          components: { Select: { optionSelectedBg: "#FDF0F0", optionActiveBg: "#F8FAFC", optionHeight: 34 } },
        }}
      >
        <Select
          variant="borderless"
          className={`q-ant-select ${valueClass} ${inputClassName}`}
          aria-label={typeof label === "string" ? label : "Status"}
          value={value || undefined}
          disabled={disabled}
          onChange={onChange}
          showSearch={
            searchable
              ? {
                  filterOption: (input, option) =>
                    `${option?.value} ${option?.text}`.toLowerCase().includes(input.toLowerCase()),
                }
              : false
          }
          options={items.map((o) => ({ value: o.value, text: o.label, label: renderOption(o.value, o.label, statusField) }))}
        />
      </ConfigProvider>
    </div>
  );
};
