import { useState } from "react";
import { InboxIcon, MegaphoneIcon, XIcon } from "lucide-react";

export function AnnouncementBanner({ title, description }: { title: string; description: string }) {
  const [visible, setVisible] = useState(true);

  if (!visible) {
    return (
      <div className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed border-[#CBD5E1] bg-slate-50 px-4 py-6 text-center">
        <InboxIcon className="size-8 text-slate-400" strokeWidth={1.5} aria-hidden />
        <p className="text-sm font-semibold text-[#0F172A]">List is empty</p>
        <p className="text-xs text-[#64748B]">No Free-Issue GRNs yet.</p>
      </div>
    );
  }

  return (
    <div role="status" className="flex w-full items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
      <MegaphoneIcon className="mt-0.5 size-4 shrink-0 text-[#A00000]" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-[#5F0000]">{title}</p>
        <p className="mt-0.5 text-sm text-[#A00000]">{description}</p>
      </div>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => setVisible(false)}
        className="-mr-1 -mt-1 flex size-7 shrink-0 items-center justify-center rounded-md text-[#A00000]/70 hover:bg-red-100 hover:text-[#A00000]"
      >
        <XIcon className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}