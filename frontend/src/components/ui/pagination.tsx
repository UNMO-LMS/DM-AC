// items-pagination (change1)
import * as React from "react";
import { ChevronLeftIcon, ChevronRightIcon, MoreHorizontalIcon } from "lucide-react";
import { cn } from "../../lib/utils";

export function Pagination({ className, ...props }: React.ComponentProps<"nav">) {
  return <nav aria-label="pagination" className={cn("flex justify-center", className)} {...props} />;
}

export function PaginationContent({ className, ...props }: React.ComponentProps<"ul">) {
  return <ul className={cn("m-0 flex list-none flex-row flex-wrap items-center gap-0.5 rounded-lg border border-gray-200 bg-white p-1", className)} {...props} />;
}

export function PaginationItem(props: React.ComponentProps<"li">) {
  return <li {...props} />;
}

type PaginationLinkProps = React.ComponentProps<"a"> & { isActive?: boolean; disabled?: boolean };

export function PaginationLink({ className, isActive, disabled, onClick, ...props }: PaginationLinkProps) {
  return (
    <a
      href="#"
      aria-current={isActive ? "page" : undefined}
      aria-disabled={disabled || undefined}
      tabIndex={disabled ? -1 : undefined}
      onClick={(e) => {
        e.preventDefault();
        if (!disabled) onClick?.(e);
      }}
      className={cn(
        "inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-md border border-transparent px-2.5 text-sm font-medium text-gray-700 no-underline transition-colors hover:bg-[#FFF1F2] hover:text-[#A00000]",
        isActive && "border-[#A00000] text-[#A00000]",
        disabled && "pointer-events-none opacity-40",
        className
      )}
      {...props}
    />
  );
}

type PageItem = { label: number | string; targetPage?: number; isEllipsis?: boolean };

export function BoxedPager({ page, total, items, onPage }: { page: number; total: number; items: PageItem[]; onPage: (p: number) => void }) {
  return (
    <Pagination>
      <PaginationContent>
        <PaginationItem>
          <PaginationLink aria-label="Go to previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            <ChevronLeftIcon className="size-4" />
            <span className="hidden sm:block">Previous</span>
          </PaginationLink>
        </PaginationItem>
        {items.map((it, i) => (
          <PaginationItem key={i}>
            <PaginationLink
              isActive={it.label === page}
              aria-label={it.isEllipsis ? `Jump to page ${it.targetPage}` : `Page ${it.label}`}
              onClick={() => it.targetPage && onPage(it.targetPage)}
            >
              {it.isEllipsis ? <MoreHorizontalIcon className="size-4" /> : it.label}
            </PaginationLink>
          </PaginationItem>
        ))}
        <PaginationItem>
          <PaginationLink aria-label="Go to next page" disabled={page >= total} onClick={() => onPage(page + 1)}>
            <span className="hidden sm:block">Next</span>
            <ChevronRightIcon className="size-4" />
          </PaginationLink>
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}