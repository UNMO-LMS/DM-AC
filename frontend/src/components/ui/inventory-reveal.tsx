import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { Skeleton } from "./v-skeleton-8-utils/skeleton";

const card = "rounded-xl border border-[#E2E8F0] bg-white p-5";

export function InventorySkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-label="Loading inventory">
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`${card} min-h-[180px] space-y-4`}>
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-12 w-20" />
            <Skeleton className="h-3 w-36" />
          </div>
        ))}
      </div>
      {[0, 1].map((i) => (
        <div key={i} className={`${card} space-y-3`}>
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ))}
    </div>
  );
}

export function ItemPageSkeleton() {
  return (
    <div className="space-y-5 p-4 sm:p-6">
      <Skeleton className="h-6 w-64 max-w-full" />
      <Skeleton className="h-9 w-full" />
      <InventorySkeleton />
    </div>
  );
}

export function InventoryReveal({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <div className="flex min-w-0 flex-col gap-6">
      {React.Children.toArray(children).map((child, index) => (
        <motion.div
          key={React.isValidElement(child) && child.key != null ? child.key : index}
          className="min-w-0"
          initial={reduce ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: index * 0.1, ease: "easeOut" }}
        >
          {child}
        </motion.div>
      ))}
    </div>
  );
}