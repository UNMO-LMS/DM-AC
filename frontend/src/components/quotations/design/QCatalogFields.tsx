import React from "react";
import { Checkbox, Input } from "antd";
import { QFieldShell } from "./QField";

type ReadOnlyProps = {
  id: string;
  label: React.ReactNode;
  value?: string | number | null;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  hint?: string;
  className?: string;
};

/** Read-only value (Item Origin, UOM, Item Type, calculated Unit Price, Material ETA). Same height / font as QInput. */
export const QReadOnlyField: React.FC<ReadOnlyProps> = ({ id, label, value, prefix, suffix, hint, className }) => {
  const text = value === undefined || value === null || value === "" ? "\u2014" : String(value);
  return (
    <QFieldShell id={id} label={label} hint={hint} className={className ? `q-f--ro ${className}` : "q-f--ro"}>
      <Input id={id} size="large" value={text} prefix={prefix} suffix={suffix} disabled />
    </QFieldShell>
  );
};

type CheckboxProps = {
  id: string;
  label: React.ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
};

/** Checkbox in a box of the same height as every other field (Free Issue Material). */
export const QCheckboxField: React.FC<CheckboxProps> = ({ id, label, checked, onChange, disabled, className }) => (
  <div className={`q-cb${checked ? " q-cb--on" : ""}${className ? ` ${className}` : ""}`}>
    <Checkbox id={id} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)}>
      {label}
    </Checkbox>
  </div>
);
