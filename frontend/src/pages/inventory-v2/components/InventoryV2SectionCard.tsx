import React from "react";
import { inv2SectionCardClass, inv2SectionCardHeaderClass } from "../inventoryV2Ui";

type Props = {
  iconSrc: string;
  title: React.ReactNode;
  subtitle?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  bodyClassName?: string;
  /** Basic Info jaisa header, bina icon ke */
  plainHeader?: boolean;
};

export const InventoryV2SectionCard: React.FC<Props> = ({
  iconSrc,
  title,
  subtitle,
  headerRight,
  children,
  bodyClassName = "p-5 sm:p-6",
  plainHeader = false,
}) => (
  <section className={inv2SectionCardClass}>
    <header
      className={
        plainHeader
          ? "flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-3.5 py-2.5 min-h-[57px] border-b border-[rgba(160,0,0,0.12)] bg-[linear-gradient(90deg,rgba(160,0,0,0.09)_0%,rgba(160,0,0,0.03)_100%)]"
          : inv2SectionCardHeaderClass
      }
    >
      <div className="flex items-start gap-3 min-w-0">
        {!plainHeader && (
        <div
          className="w-10 h-10 rounded-full bg-[#F4D5D5] flex items-center justify-center shrink-0"
          aria-hidden
        >
          <img src={iconSrc} alt="" className="w-[22px] h-[22px]" />
        </div>
        )}
        <div className="min-w-0">
          <h2
            className={
              plainHeader
                ? "text-[16px] leading-6 font-semibold text-[#0F172A]"
                : "text-[15px] font-bold text-[#1F192F] leading-tight"
            }
          >{title}</h2>
          {subtitle ? (
            <p className="text-[12px] text-[#6B7280] mt-0.5">{subtitle}</p>
          ) : null}
        </div>
      </div>
      {headerRight ? <div className="shrink-0">{headerRight}</div> : null}
    </header>
    <div className={bodyClassName}>{children}</div>
  </section>
);
