import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Save, Trash2 } from "lucide-react";
import "./unsaved-changes-modal.css";

interface Props {
  isOpen: boolean;
  onCancel: () => void;
  onDiscard: () => void;
  onSave: () => void;
  /** "leave" = dusre page par jana, "reload" = F5 / Ctrl+R. */
  mode?: "leave" | "reload";
}

export const UnsavedChangesModal: React.FC<Props> = ({
  isOpen,
  onCancel,
  onDiscard,
  onSave,
  mode = "leave",
}) => {
  const saveRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;

  // ESC = Cancel
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        cancelRef.current();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [isOpen]);

  // dialog khulte hi "Save changes" par focus
  useEffect(() => {
    if (!isOpen) return;
    const t = window.setTimeout(() => saveRef.current?.focus(), 30);
    return () => window.clearTimeout(t);
  }, [isOpen]);

  if (!isOpen || typeof document === "undefined") return null;

  const isReload = mode === "reload";
  const title = isReload ? "Reload this page?" : "Unsaved changes";
  const description = isReload
    ? "You have unsaved changes in this form. If you reload now, they will be lost. Save them first, or reload anyway."
    : "You have unsaved changes in this form. If you leave now, your changes will be lost. Would you like to save them before leaving?";
  const discardLabel = isReload ? "Reload anyway" : "Discard";

  return createPortal(
    <div
      className="uc-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        className="uc-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="uc-title"
        aria-describedby="uc-desc"
      >
        <div className="uc-head">
          <div className="uc-icon" aria-hidden="true">
            <AlertTriangle size={18} strokeWidth={2} />
          </div>
          <h3 id="uc-title" className="uc-title">
            {title}
          </h3>
          <p id="uc-desc" className="uc-desc">
            {description}
          </p>
        </div>

        <div className="uc-actions">
          <button type="button" className="uc-btn uc-btn--outline" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="uc-btn uc-btn--danger" onClick={onDiscard}>
            <Trash2 size={15} aria-hidden="true" /> {discardLabel}
          </button>
          <button
            ref={saveRef}
            type="button"
            className="uc-btn uc-btn--primary"
            onClick={onSave}
          >
            <Save size={15} aria-hidden="true" /> Save changes
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
