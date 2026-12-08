import { FieldHelpHover } from "../ui/FieldHelpHover";

interface FormFieldLabelProps {
  label: string;
  required?: boolean;
  htmlFor?: string;
  help?: string;
  /** Compact labels for dense transaction forms (e.g. Sales Order redesign). */
  compact?: boolean;
}

export function FormFieldLabel({ label, required, htmlFor, help, compact }: FormFieldLabelProps) {
  return (
    <div className="flex items-center gap-2">
      <label
        htmlFor={htmlFor}
        className={compact ? "text-[11.5px] font-bold text-[#1c1c1e]" : "text-[13px] font-bold text-gray-800"}
      >
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {help && <FieldHelpHover text={help} label={label} />}
    </div>
  );
}
