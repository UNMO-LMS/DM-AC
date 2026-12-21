import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative overflow-hidden rounded-md bg-gray-200/80",
        "after:absolute after:inset-0 after:-translate-x-full after:content-['']",
        "after:bg-gradient-to-r after:from-transparent after:via-white/80 after:to-transparent",
        "after:animate-[skeleton-shimmer_1.6s_infinite] motion-reduce:after:hidden",
        className,
      )}
      {...props}
    />
  );
}