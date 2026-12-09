import React from "react";
import { Input } from "antd";
import type { InputProps } from "antd";
import "./fields.css";
import { TextGenerateEffect } from "@/components/ui/text-generate-effect";

type ShellProps = {
  id?: string;
  label: React.ReactNode;
  required?: boolean;
  error?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
};

/** Label above, control, one line of hint or error below. Same for every field. */
export const QFieldShell: React.FC<ShellProps> = ({ id, label, required, error, hint, className, children }) => (
  <div className={className ? `q-f ${className}` : "q-f"}>
    <label className="q-f__label" htmlFor={id}>
      {typeof label === "string" ? (<TextGenerateEffect as="span" staggerDuration={0.05} transition={{ duration: 0.4 }}>{label}</TextGenerateEffect>) : label}
      {required ? <span className="q-f__req" aria-hidden> *</span> : null}
    </label>
    {children}
    {error ? (
      <div className="q-f__msg q-f__msg--error" role="alert">
        {error}
      </div>
    ) : hint ? (
      <div className="q-f__msg">{hint}</div>
    ) : null}
  </div>
);

type QInputProps = Omit<InputProps, "onChange" | "status" | "size"> & {
  label: React.ReactNode;
  id: string;
  required?: boolean;
  error?: string;
  hint?: string;
  onChange?: (value: string) => void;
};

export const QInput: React.FC<QInputProps> = ({ label, id, required, error, hint, onChange, ...rest }) => (
  <QFieldShell id={id} label={label} required={required} error={error} hint={hint}>
    <Input
      {...rest}
      id={id}
      size="large"
      status={error ? "error" : undefined}
      onChange={(e) => onChange?.(e.target.value)}
    />
  </QFieldShell>
);

type QTextAreaProps = Omit<React.ComponentProps<typeof Input.TextArea>, "onChange" | "status" | "size"> & {
  label: React.ReactNode;
  id: string;
  required?: boolean;
  error?: string;
  hint?: string;
  onChange?: (value: string) => void;
};

/** Multi-line input area: same look as QInput, grows as you type, Enter = new line. */
export const QTextArea: React.FC<QTextAreaProps> = ({ label, id, required, error, hint, onChange, ...rest }) => (
  <QFieldShell id={id} label={label} required={required} error={error} hint={hint} className="q-f--area">
    <Input.TextArea
      {...rest}
      id={id}
      size="large"
      status={error ? "error" : undefined}
      autoSize={{ minRows: 2, maxRows: 8 }}
      onChange={(e) => onChange?.(e.target.value)}
    />
  </QFieldShell>
);
