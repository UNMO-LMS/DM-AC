import React from "react";
import { AlertCircle, CheckCircle2, Info, Loader2 } from "lucide-react";

type SaveState = "saved" | "saving" | "pending" | "error";

type Props = {
  /** Existing record — show live save status. */
  isEdit: boolean;
  saveState?: SaveState;
  /** Optional meta line for edit mode (e.g. last updated). */
  meta?: React.ReactNode;
  /** Create-mode primary action label shown in bold. */
  createActionLabel: string;
  /** What is being created ("quotation" | "sales order"). */
  entityLabel: string;
  /** Extra controls on create banner (e.g. select customer). */
  createExtra?: React.ReactNode;
  className?: string;
};

/**
 * High-contrast save / create guidance for FormHeroShell pages.
 * Renders as a solid light banner so text stays readable on the dark hero.
 */
export function FormAutosaveBanner({
  isEdit,
  saveState = "saved",
  meta,
  createActionLabel,
  entityLabel,
  createExtra,
  className = "",
}: Props) {
  if (!isEdit) {
    return (
      <div
        className={`mb-4 rounded-xl border border-white/25 bg-white/95 px-4 py-3 shadow-sm backdrop-blur-sm ${className}`}
        role="note"
      >
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#A00000]" aria-hidden />
            <p className="m-0 text-[13px] leading-relaxed text-[#1c1c1e]">
              Click <strong className="font-semibold text-[#A00000]">{createActionLabel}</strong> once
              to create this {entityLabel}. After that, every field saves automatically.
            </p>
          </div>
          {createExtra ? <div className="shrink-0 flex items-center gap-2">{createExtra}</div> : null}
        </div>
      </div>
    );
  }

  const isSaving = saveState === "saving";
  const isPending = saveState === "pending";
  const isError = saveState === "error";

  return (
    <div
      className={`mb-4 flex flex-wrap items-center gap-2 rounded-xl border px-3.5 py-2.5 shadow-sm backdrop-blur-sm ${
        isError
          ? "border-red-200 bg-red-50/95"
          : isSaving
            ? "border-amber-200 bg-amber-50/95"
            : "border-emerald-200 bg-emerald-50/95"
      } ${className}`}
      aria-live="polite"
    >
      {isError ? (
        <>
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden />
          <span className="text-[13px] font-semibold text-red-800">
            Autosave failed — use Retry Save
          </span>
        </>
      ) : isSaving ? (
        <>
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-700" aria-hidden />
          <span className="text-[13px] font-semibold text-amber-900">Saving…</span>
        </>
      ) : isPending ? (
        <>
          <Loader2 className="h-4 w-4 shrink-0 text-amber-600 opacity-70" aria-hidden />
          <span className="text-[13px] font-semibold text-amber-900">Unsaved changes</span>
        </>
      ) : (
        <>
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
          <span className="text-[13px] font-semibold text-emerald-800">All changes saved</span>
        </>
      )}
      {meta ? (
        <span className="text-[12px] font-medium text-[#4b4b50]">{meta}</span>
      ) : null}
    </div>
  );
}
