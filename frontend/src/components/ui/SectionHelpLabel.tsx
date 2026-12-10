import { FieldHelpHover } from "./FieldHelpHover";

interface SectionHelpLabelProps {
  title: string;
  subtitle?: React.ReactNode;
  help?: string;
}

export function SectionHelpLabel({ title, subtitle, help }: SectionHelpLabelProps) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center gap-2">
        <h3 className="text-[15px] font-bold text-gray-900">{title}</h3>
        {help && <FieldHelpHover text={help} label={title} />}
      </div>
      {subtitle != null && subtitle !== "" ? (
        <div className="text-[12px] leading-snug">{subtitle}</div>
      ) : null}
    </div>
  );
}
