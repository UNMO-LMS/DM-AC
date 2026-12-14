import React from "react";
import {
  AppAnchoredSelect,
  type AppAnchoredSelectOption,
} from "../ui/anchored-select";
import { QuotationDesignContext } from "./design/designContext";
import { QuotationAntSelect } from "./design/QuotationAntSelect";

export type QuotationSelectOption = AppAnchoredSelectOption;

type Props = {
  label: React.ReactNode;
  value: string;
  options: QuotationSelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  fieldBoxClassName?: string;
  inputClassName?: string;
  labelClassName?: string;
  tierField?: boolean;
  statusPartial?: boolean;
  statusField?: boolean;
  /** Selected value par X dikhao, click se unselect. */
  clearable?: boolean;
  required?: boolean;
  /** change13: open par shimmer (ms). */
  shimmerOnOpenMs?: number;
  /** Shown under the field inside the Ant Design quotation form. */
  error?: string;
};

/** Quotation field select — delegates to `AppAnchoredSelect`. */
export const QuotationFieldSelect: React.FC<Props> = (props) => {
  // Ant Design only inside the quotation form; other modules keep the old dropdown.
  const useAnt = React.useContext(QuotationDesignContext);
  if (useAnt) return <QuotationAntSelect {...props} />;
  const { statusField, error: _error, required: _required, clearable: _clearable, shimmerOnOpenMs: _shimmerOnOpenMs, ...rest } = props;
  return (
    <AppAnchoredSelect
      {...rest}
      statusField={statusField}
      variant={statusField ? "status" : "default"}
    />
  );
};