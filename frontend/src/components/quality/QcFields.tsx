import React from "react";
import { Search } from "lucide-react";
import { AnimatedSelect } from "../quotations/design/AnimatedSelect";
import { QDatePicker } from "../quotations/design/QDatePicker";
import { QFieldShell, QInput, QTextArea } from "../quotations/design/QField";
import { TextGenerateEffect } from "../ui/text-generate-effect";
import { FieldHelpHover } from "../ui/FieldHelpHover";

/* Quality Inspection fields, built from the Create Quotation field components. */

export const qcDirty = { mark: () => {} };

type Common = {
  label: string;
  help?: string;
  dataTutorial?: string;
  /** Kept so the existing form markup stays unchanged. */
  compact?: boolean;
};

const fieldId = (label: string) => `qc-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

const labelWithHelp = (label: string, help?: string) => (
  <>
    <TextGenerateEffect as="span" staggerDuration={0.05} transition={{ duration: 0.4 }}>
      {label}
    </TextGenerateEffect>
    {help ? <FieldHelpHover text={help} label={label} /> : null}
  </>
);

type FormInputProps = Common &
  Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "size" | "prefix"> & {
    error?: string;
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  };

export const FormInput: React.FC<FormInputProps> = ({
  label, help, dataTutorial, compact: _compact, error, required, type, value, placeholder, onChange, ...rest
}) => (
  <div data-tutorial={dataTutorial}>
    {type === "date" ? (
      <QDatePicker
        label={label}
        labelExtra={help ? <FieldHelpHover text={help} label={label} /> : null}
        required={required}
        value={String(value ?? "")}
        onChange={(iso) => (qcDirty.mark(), onChange)({ target: { value: iso } } as React.ChangeEvent<HTMLInputElement>)}
      />
    ) : (
      <QInput
        {...(rest as object)}
        id={fieldId(label)}
        label={labelWithHelp(label, help)}
        required={required}
        aria-required={required}
        type={type}
        value={value as string}
        placeholder={placeholder}
        suffix={placeholder?.startsWith("Search") ? <Search className="qci-search-icon" aria-hidden /> : undefined}
        error={error}
        onChange={(v) => onChange({ target: { value: v } } as React.ChangeEvent<HTMLInputElement>)}
        {...({ required } as object)}
      />
    )}
  </div>
);

type FormSelectProps = Common & {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  placeholder?: string;
};

export const FormSelect: React.FC<FormSelectProps> = ({
  label, help, dataTutorial, value, onChange, options, placeholder,
}) => (
  <div data-tutorial={dataTutorial}>
    <QFieldShell label={labelWithHelp(label, help)}>
      <AnimatedSelect
        ariaLabel={label}
        value={value || undefined}
        valueLabel={value || undefined}
        options={options.map((o) => ({ value: o, label: o }))}
        placeholder={placeholder ?? "Select"}
        onChange={(v) => { qcDirty.mark(); onChange(v); }}
        onClear={placeholder && value ? () => { qcDirty.mark(); onChange(""); } : undefined}
      />
    </QFieldShell>
  </div>
);

type FormTextareaProps = Common & {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  placeholder?: string;
  rows?: number;
};

export const FormTextarea: React.FC<FormTextareaProps> = ({
  label, help, dataTutorial, value, onChange, placeholder,
}) => (
  <div data-tutorial={dataTutorial}>
    <QTextArea
      id={fieldId(label)}
      label={labelWithHelp(label, help)}
      value={value}
      placeholder={placeholder}
      onChange={(v) => onChange({ target: { value: v } } as React.ChangeEvent<HTMLTextAreaElement>)}
    />
  </div>
);
