import { useState } from "react";

interface Props {
  anchor: DOMRect;
  startAt: string;
  endAt: string;
  onSave: (title: string) => void;
  onMore: (title: string) => void;
  onClose: () => void;
}

export function QuickCreatePopover({ anchor, onSave, onMore, onClose }: Props) {
  const [title, setTitle] = useState("");
  const top = Math.min(anchor.top, window.innerHeight - 120);
  const left = Math.min(Math.max(8, anchor.left), window.innerWidth - 280);

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div
        className="fixed z-50 w-64 bg-white rounded-xl shadow-lg border border-[#EEEEEF] p-3 space-y-2"
        style={{ top, left }}
      >
        <input
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Add title"
          className="w-full text-sm font-semibold outline-none border-b border-gray-100 pb-2"
          onKeyDown={(e) => {
            if (e.key === "Enter" && title.trim()) onSave(title.trim());
          }}
        />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="text-xs text-gray-500 px-2 py-1">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => title.trim() && onMore(title.trim())}
            className="text-xs text-[#6B7280] px-2 py-1"
          >
            More options
          </button>
          <button
            type="button"
            onClick={() => title.trim() && onSave(title.trim())}
            className="text-xs font-semibold text-white bg-[#A00000] px-3 py-1 rounded-full"
          >
            Save
          </button>
        </div>
      </div>
    </>
  );
}
