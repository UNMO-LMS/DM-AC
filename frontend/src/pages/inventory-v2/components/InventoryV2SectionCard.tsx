import React from "react";
import { inv2SectionCardClass, inv2SectionCardHeaderClass } from "../inventoryV2Ui";

type Props = {
  iconSrc: string;
  title: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  bodyClassName?: string;
};

export const InventoryV2SectionCard: React.FC<Props> = ({
  iconSrc,
  title,
  subtitle,
  headerRight,
  children,
  bodyClassName = "p-5 sm:p-6",
}) => (
  <section className={inv2SectionCardClass}>
    <header className={inv2SectionCardHeaderClass}>
      <div className="flex items-start gap-3 min-w-0">
        <div
          className="w-10 h-10 rounded-full bg-[#F4D5D5] flex items-center justify-center shrink-0"
          aria-hidden
        >
          <img src={iconSrc} alt="" className="w-[22px] h-[22px]" />
        </div>
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold text-[#1F192F] leading-tight">{title}</h2>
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
