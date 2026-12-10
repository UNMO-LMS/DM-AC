import React from "react";

type Props = {
  visible: boolean;
  onDismiss?: () => void;
};

/** Bottom-right autosave pill (Figma · 784-37780) — single line, fixed 182×38. */
export const QuotationAutosaveToast: React.FC<Props> = ({ visible, onDismiss }) => (
  <div
    className={`q-quotation-autosave-toast pointer-events-auto ${visible ? "" : "q-quotation-autosave-toast--exit"}`}
    role="status"
    aria-live="polite"
  >
    <button
      type="button"
      className="q-quotation-autosave-toast__pill"
      onClick={onDismiss}
      aria-label="Auto-saved"
    >
      <span className="q-quotation-autosave-toast__label">Auto-saved</span>
      <span className="q-quotation-autosave-toast__dot" aria-hidden>
        ·
      </span>
      <span className="q-quotation-autosave-toast__time">Just now</span>
    </button>
  </div>
);