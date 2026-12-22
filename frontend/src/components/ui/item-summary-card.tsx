import React from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { Boxes, CheckCircle2, Lock, Truck } from "lucide-react";

/** Workout-summary style card, adapted for a catalog item. */
export interface ItemSummaryCardProps {
  name: string;
  description?: string;
  status: string;
  unit: string;
  media: React.ReactNode;
  stock: { onHand: number; available: number; reserved: number; incoming: number };
  details: { icon: React.ReactNode; label: string; value: string }[];
}

const EMPTY = "\u2014";

const list: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.05, delayChildren: 0.1 } },
};

const row: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.25, ease: "easeOut" } },
};

export const ItemSummaryCard: React.FC<ItemSummaryCardProps> = ({
  name,
  description,
  status,
  unit,
  media,
  stock,
  details,
}) => {
  const reduceMotion = useReducedMotion();
  const initial = reduceMotion ? "visible" : "hidden";
  const active = status.toLowerCase() === "active";

  const stats = [
    { icon: <Boxes size={16} />, label: "On Hand", value: stock.onHand, tone: "bg-blue-100 text-blue-600" },
    { icon: <CheckCircle2 size={16} />, label: "Available", value: stock.available, tone: "bg-green-100 text-green-600" },
    { icon: <Lock size={16} />, label: "Reserved", value: stock.reserved, tone: "bg-amber-100 text-amber-600" },
    { icon: <Truck size={16} />, label: "On Order", value: stock.incoming, tone: "bg-purple-100 text-purple-600" },
  ];

  return (
    <motion.div variants={list} initial={initial} animate="visible" className="space-y-4">
      <motion.div variants={row} className="flex gap-3 rounded-2xl bg-gray-50 p-3">
        <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-gray-200 bg-white flex items-center justify-center">
          {media}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-base font-semibold text-gray-900 break-words">{name}</div>
          {description ? <p className="text-xs text-gray-500 break-words">{description}</p> : null}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                active ? "bg-green-100 text-green-700" : "bg-gray-200 text-gray-700"
              }`}
            >
              {status}
            </span>
            <span className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-medium text-gray-600">
              Unit: {unit}
            </span>
          </div>
        </div>
      </motion.div>

      <motion.ul variants={list} className="space-y-2">
        {stats.map((stat) => (
          <motion.li
            key={stat.label}
            variants={row}
            className="flex items-center justify-between rounded-full bg-gray-50 py-1.5 pl-2 pr-4"
          >
            <div className="flex items-center gap-3">
              <span className={`flex h-8 w-8 items-center justify-center rounded-full ${stat.tone}`}>{stat.icon}</span>
              <span className="text-sm font-medium text-gray-700">{stat.label}</span>
            </div>
            <span className="text-base font-bold text-gray-900">
              {stat.value.toLocaleString("en-US")}
              <span className="ml-1 text-xs font-normal text-gray-500">{unit}</span>
            </span>
          </motion.li>
        ))}
      </motion.ul>

      <motion.div variants={row} className="grid grid-cols-2 gap-2">
        {details.map((d) => (
          <div key={d.label} className="min-w-0 rounded-2xl border border-gray-100 bg-white p-3 shadow-sm">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500">
              <span className="text-[#A00000]">{d.icon}</span>
              {d.label}
            </div>
            <div
              className={`mt-1 text-[13px] font-semibold break-words ${
                d.value === EMPTY ? "text-gray-300" : "text-gray-900"
              }`}
            >
              {d.value}
            </div>
          </div>
        ))}
      </motion.div>
    </motion.div>
  );
};
