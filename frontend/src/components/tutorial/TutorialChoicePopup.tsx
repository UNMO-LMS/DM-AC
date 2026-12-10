import { useEffect } from "react";
import { createPortal } from "react-dom";
import { BookOpen, Map, X } from "lucide-react";
import { useTutorial } from "../../contexts/TutorialContext";

interface TutorialChoicePopupProps {
  stepCount?: number;
  entityLabel?: string;
}

export function TutorialChoicePopup({
  stepCount = 11,
  entityLabel = "this form",
}: TutorialChoicePopupProps) {
  const { mode, chooseFields, cancel } = useTutorial();
  const open = mode === "choice";

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") cancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, cancel]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[10050] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-slate-900/50"
        onClick={cancel}
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tutorial-choice-title"
        className="relative w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/5"
      >
        <div className="bg-gradient-to-br from-[#A00000] to-[#7A0000] px-6 py-5 text-white">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
                <Map className="h-5 w-5" />
              </div>
              <div>
                <h3 id="tutorial-choice-title" className="text-lg font-bold leading-tight">
                  Quick walkthrough
                </h3>
                <p className="mt-0.5 text-sm text-white/80">
                  {stepCount} steps · about 2 min
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={cancel}
              className="rounded-lg p-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="px-6 py-5">
          <p className="text-sm leading-relaxed text-gray-600">
            We&apos;ll walk you through {entityLabel} field by field — highlighting each
            section and explaining what to enter.
          </p>

          <ul className="mt-4 space-y-2 text-sm text-gray-700">
            <li className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-50 text-xs font-bold text-[#A00000]">
                1
              </span>
              Each field is spotlighted on screen
            </li>
            <li className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-50 text-xs font-bold text-[#A00000]">
                2
              </span>
              Short tips tell you what to fill in
            </li>
            <li className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-50 text-xs font-bold text-[#A00000]">
                3
              </span>
              Skip or exit any time — your data stays safe
            </li>
          </ul>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={chooseFields}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#A00000] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#8A0000]"
            >
              <Map className="h-4 w-4" />
              Start tour
            </button>
            <button
              type="button"
              onClick={cancel}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-5 py-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-800"
            >
              <BookOpen className="h-4 w-4" />
              I&apos;ll explore myself
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
