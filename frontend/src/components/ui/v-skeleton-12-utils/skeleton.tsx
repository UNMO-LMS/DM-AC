import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import "./skeleton.css";

function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("q-shimmer rounded-md", className)} {...props} />;
}

export { Skeleton };
