import React from "react";
import { ArrowLeft } from "lucide-react";

type Props = {
  title: string;
  subtitle: string;
  onBack: () => void;
  backLabel?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
};

/** Figma: converted full-page card (Email / Preview) inside quotation workflow. */
export const QuotationWorkflowScreenShell: React.FC<Props> = ({
  title,
  subtitle,
  onBack,
  backLabel = "Back to Details",
  children,
  footer,
}) => {
  return (
    <article
      className="q-quotation-workflow-screen"
      data-plumb-id="article-converted-screen-card-email-quot"
    >
      <header
        className="q-quotation-workflow-screen__header"
        data-plumb-id="card-header"
      >
        <div className="q-quotation-workflow-screen__header-copy">
          <h2 className="q-quotation-workflow-screen__title" data-plumb-id="email-quotation">
            {title}
          </h2>
          <p className="q-quotation-workflow-screen__subtitle">{subtitle}</p>
        </div>
        <button
          type="button"
          className="q-quotation-workflow-screen__back"
          data-plumb-id="button-back-to-details-button-replacing"
          onClick={onBack}
        >
          <ArrowLeft className="q-quotation-workflow-screen__back-icon" aria-hidden strokeWidth={2.25} />
          <span>{backLabel}</span>
        </button>
      </header>

      <div className="q-quotation-workflow-screen__body" data-plumb-id="form-content">
        {children}
      </div>

      {footer ? (
        <footer className="q-quotation-workflow-screen__footer" data-plumb-id="card-bottom-actions">
          {footer}
        </footer>
      ) : null}
    </article>
  );
};