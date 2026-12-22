import React from "react";
import { Activity, Hammer, ShoppingCart, FileEdit, Archive } from "lucide-react";
import type { ItemsSummary } from "../../types/item.types";
import { StatCard } from "../dashboard/StatCards";

// Jobs page wale card ke rang; icon ka rang wohi jo pehle tha
const JOB_STYLE = {
  make: { iconBg: "bg-[#1889A5]", gradient: "bg-[radial-gradient(circle_at_100%_100%,_#cffafe_0%,_transparent_60%)]" },
  buy: { iconBg: "bg-[#292675]", gradient: "bg-[radial-gradient(circle_at_100%_100%,_#e0e7ff_0%,_transparent_60%)]" },
  sell: { iconBg: "bg-[#963CB0]", gradient: "bg-[radial-gradient(circle_at_100%_100%,_#f3e8ff_0%,_transparent_60%)]" },
  draft: { iconBg: "bg-[#9277DD]", gradient: "bg-[radial-gradient(circle_at_100%_100%,_#ede9fe_0%,_transparent_60%)]" },
  archived: { iconBg: "bg-[#A5A5A5]", gradient: "bg-[radial-gradient(circle_at_100%_100%,_#e5e7eb_0%,_transparent_60%)]" },
};
import { formatMoney } from "../../lib/quotationMath";
import hammerIcon from "../../assets/inventory/hammer.svg";
import buyIcon from "../../assets/inventory/buy.svg";
import sellIcon from "../../assets/inventory/sell.svg";
import draftIcon from "../../assets/inventory/draft.svg";
import archivedIcon from "../../assets/inventory/archieved.svg";

interface Props {
  summary: ItemsSummary;
  highlight?: "make" | "buy" | "all";
  /** Inventory 2 — use branded SVG icons from assets/inventory. */
  useInventoryIcons?: boolean;
  showAmounts?: boolean;
}

const CARD_BORDER = "1px solid #DCDCDC";
const CARD_RADIUS = "14px";
const ICON_BOX_CLASS =
  "w-[49px] h-[46px] rounded-[11px] flex items-center justify-center shrink-0";

const CARDS = [
  {
    key: "make" as const,
    label: "Make",
    cardGradient:
      "linear-gradient(89.85deg, rgba(255, 255, 255, 0.26) 47.35%, rgba(160, 0, 0, 0.26) 139.06%)",
    iconBoxBg: "#FFDDDD",
    iconColor: "text-[#A00000]",
    icon: Hammer,
    iconSrc: hammerIcon,
  },
  {
    key: "buy" as const,
    label: "Buy",
    cardGradient:
      "linear-gradient(89.85deg, rgba(255, 255, 255, 0.26) 47.35%, rgba(92, 27, 111, 0.26) 139.06%)",
    iconBoxBg: "#F7DAFF",
    iconColor: "text-[#5C1B6F]",
    icon: ShoppingCart,
    iconSrc: buyIcon,
  },
  {
    key: "sell" as const,
    label: "Sell",
    cardGradient:
      "linear-gradient(89.85deg, rgba(255, 255, 255, 0.26) 47.35%, rgba(16, 112, 56, 0.26) 139.06%)",
    iconBoxBg: "#DFFFEC",
    iconColor: "text-[#107038]",
    icon: Activity,
    iconSrc: sellIcon,
  },
  {
    key: "draft" as const,
    label: "Draft",
    cardGradient:
      "linear-gradient(89.85deg, rgba(255, 255, 255, 0.26) 47.35%, rgba(200, 130, 0, 0.26) 139.06%)",
    iconBoxBg: "#FFEDD0",
    iconColor: "text-[#A06000]",
    icon: FileEdit,
    iconSrc: draftIcon,
  },
  {
    key: "archived" as const,
    label: "Archived",
    cardGradient:
      "linear-gradient(89.85deg, rgba(255, 255, 255, 0.26) 47.35%, rgba(92, 92, 92, 0.26) 139.06%)",
    iconBoxBg: "#E1E1E1",
    iconColor: "text-[#4B5563]",
    icon: Archive,
    iconSrc: archivedIcon,
  },
];

export const ItemsSummaryCards: React.FC<Props> = ({
  summary,
  highlight = "all",
  useInventoryIcons = false,
  showAmounts = false,
}) => showAmounts ? (
  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 w-full min-w-0">
    {CARDS.map(({ key, label, iconSrc }, index) => {
      const data = summary[key];
      return (
        <StatCard
          key={key}
          index={index}
          compact
          title={label}
          value={"count" in data ? data.count : 0}
          subtitle={"value" in data ? formatMoney(Number(data.value) || 0) : "\u00a0"}
          percentage=""
          sparklineData={[]}
          sparklineColor=""
          icon={<img src={iconSrc} alt="" className="w-4 h-4 brightness-0 invert" />}
          iconBgColor={JOB_STYLE[key].iconBg}
          gradientClass={JOB_STYLE[key].gradient}
        />
      );
    })}
  </div>
) : (
  <div className="fp-cards grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 w-full min-w-0">
    {CARDS.map(({ key, label, icon: Icon, iconSrc, cardGradient, iconBoxBg, iconColor }) => {
      const data = summary[key];
      const count = "count" in data ? data.count : 0;
      const isHighlight =
        highlight === "all" ||
        (highlight === "make" && key === "make") ||
        (highlight === "buy" && key === "buy");

      return (
        <div
          key={key}
          className={`fp-card min-h-[77px] px-4 py-3 flex items-center gap-3 transition-shadow bg-white ${
            isHighlight ? "" : "opacity-95"
          }`}
          style={{
            border: CARD_BORDER,
            borderRadius: CARD_RADIUS,
            background: `${cardGradient}, #ffffff`,
          }}
        >
          <div className={`fp-card-icon ${ICON_BOX_CLASS}`} style={{ backgroundColor: iconBoxBg }}>
            {useInventoryIcons ? (
              <img src={iconSrc} alt="" className="w-[22px] h-[22px]" />
            ) : (
              Icon && <Icon className={`w-5 h-5 ${iconColor}`} strokeWidth={2.25} />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-medium text-[#6B7280] mb-0.5">{label}</div>
            <div className="text-lg font-bold text-[#1F192F] leading-none tabular-nums">{count}</div>
          </div>
          {showAmounts && "value" in data && (
            <div className="fp-card-amount">{formatMoney(Number(data.value) || 0)}</div>
          )}
        </div>
      );
    })}
  </div>
);
