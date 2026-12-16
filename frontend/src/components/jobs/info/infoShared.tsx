import React from "react";
import { Input } from "antd";

export const Field: React.FC<{
  label: string;
  hint?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}> = ({ label, hint, icon, children }) => (
  <div className="min-w-0">
    <label className="job-field__label">
      {icon}
      <span>
        {label}
        {hint ? <span className="job-field__hint"> {hint}</span> : null}
      </span>
    </label>
    {children}
  </div>
);

export const ReadOnlyInput: React.FC<{ value: string; "data-orig"?: string }> = (props) => (
  <Input readOnly variant="filled" {...props} />
);

export const FieldNote: React.FC<{ tone: "green" | "amber"; children: React.ReactNode }> = ({ tone, children }) => (
  <p className={`job-field__note job-field__note--${tone}`}>{children}</p>
);
