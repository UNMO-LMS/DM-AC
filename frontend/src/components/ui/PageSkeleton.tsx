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

const TemplateSkeleton = () => (
  <div className="w-full min-w-0 flex-1 self-start bg-[#FAFBFC]" role="status" aria-busy="true" aria-label="Loading template">
    <div className="flex h-[45px] items-center justify-between gap-3 border-b border-[#EAEAEA] bg-white pl-[19px] pr-4">
      <Skeleton className="h-4 w-36" />
      <div className="flex gap-2">
        <Skeleton className="h-[27px] w-[89px] rounded-[9px]" />
        <Skeleton className="h-[27px] w-[27px] rounded-[9px]" />
      </div>
    </div>
    <div className="grid grid-cols-1 items-start gap-[18px] p-[18px] md:grid-cols-[250px_minmax(0,1fr)] xl:grid-cols-[330px_minmax(0,1fr)]">
      <div className="min-w-0 space-y-3">
        <div className="rounded-[11px] border border-[#E5E7EB] bg-white p-[7px]">
          <div className="mb-2 flex h-7 items-center justify-between px-[9px]">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-2.5 w-10" />
          </div>
          {many(6).map((i) => (
            <div key={i} className="flex min-h-[38px] items-center gap-2.5 px-[9px]">
              <Skeleton className="h-3.5 w-3.5" />
              <Skeleton className={`h-3 ${i % 2 ? "w-36" : "w-44"}`} />
              <Skeleton className="ml-auto h-4 w-4 rounded-full" />
            </div>
          ))}
        </div>
        <div className="space-y-3 rounded-[10px] border border-[#E5E7EB] bg-white p-3">
          <Skeleton className="h-2.5 w-24" />
          <div className="flex gap-2.5">
            <Skeleton className="h-[13px] w-[13px] shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-3/4" />
            </div>
          </div>
        </div>
      </div>
      <div className="min-w-0 overflow-hidden rounded-[12px] border border-[#E5E7EB] bg-white">
        <div className="flex min-h-[58px] items-center justify-between gap-3 border-b border-[#F0E5E6] bg-[#FFF2F3] px-[18px] py-3">
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3.5 w-56 max-w-full" />
            <Skeleton className="h-2.5 w-96 max-w-full" />
          </div>
          <Skeleton className="h-[27px] w-20 shrink-0 rounded-[9px]" />
        </div>
        <div className="p-[18px]">
          <div className="flex h-[70px] items-center justify-center rounded-[10px] border border-dashed border-[#D9D9D9]">
            <Skeleton className="h-3 w-80 max-w-[80%]" />
          </div>
        </div>
      </div>
    </div>
  </div>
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
  const content = pathname.includes("contract-review-template") ? <TemplateSkeleton /> : page;
  if (!standalone) return content;
  return (
    <div className="flex min-h-screen bg-slate-50">
      <div className="hidden w-16 shrink-0 bg-black md:block" />
      {content}
    </div>
  );
};