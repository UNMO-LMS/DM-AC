import React from "react";
import { useLocation } from "react-router-dom";
import { Skeleton } from "@/components/ui/v-skeleton-12-utils/skeleton";

const card = "rounded-xl border border-slate-200 bg-white";
const many = (n: number) => Array.from({ length: n }, (_, i) => i);

const ListLayout = () => (
  <>
    <div className="flex items-center justify-between gap-3">
      <Skeleton className="h-8 w-56" />
      <div className="flex gap-3">
        <Skeleton className="h-10 w-28 rounded-lg" />
        <Skeleton className="h-10 w-28 rounded-lg" />
      </div>
    </div>
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
      {many(5).map((i) => (
        <div key={i} className={`${card} space-y-3 p-4`}>
          <Skeleton className="h-3.5 w-20" />
          <Skeleton className="h-7 w-10" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
    </div>
    <div className="flex gap-3">
      <Skeleton className="h-11 flex-1 rounded-lg" />
      <Skeleton className="h-11 w-36 rounded-lg" />
    </div>
    <div className={`${card} divide-y divide-slate-100`}>
      {many(7).map((row) => (
        <div key={row} className="grid grid-cols-4 gap-6 px-5 py-4 md:grid-cols-7">
          {many(7).map((col) => (
            <Skeleton key={col} className={`h-4 ${col > 3 ? "hidden md:block" : ""}`} />
          ))}
        </div>
      ))}
    </div>
  </>
);

const Card = ({ fields }: { fields: number }) => (
  <div className={`${card} space-y-4 p-4`}>
    <Skeleton className="h-4 w-40" />
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {many(fields).map((i) => (
        <Skeleton key={i} className="h-11 w-full rounded-lg" />
      ))}
    </div>
  </div>
);

const FormLayout = () => (
  <>
    <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-4">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-10 w-40 rounded-lg" />
    </div>
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <Card fields={8} />
        <Card fields={4} />
      </div>
      <div className="space-y-6">
        <Card fields={6} />
        <Card fields={2} />
      </div>
    </div>
  </>
);

/** Loading placeholder that follows the layout of the current route. */
export const PageSkeleton: React.FC<{ standalone?: boolean }> = ({ standalone }) => {
  const { pathname } = useLocation();
  const isForm = /\/(create|add|new|edit|view|preview)(\/|$)|\/\d+(\/|$)/.test(pathname);
  const page = (
    <div className="w-full min-w-0 flex-1 space-y-5 self-start px-3 py-5 sm:px-6" role="status" aria-busy="true" aria-label="Page loading">
      {isForm ? <FormLayout /> : <ListLayout />}
    </div>
  );
  if (!standalone) return page;
  return (
    <div className="flex min-h-screen bg-slate-50">
      <div className="hidden w-16 shrink-0 bg-black md:block" />
      {page}
    </div>
  );
};