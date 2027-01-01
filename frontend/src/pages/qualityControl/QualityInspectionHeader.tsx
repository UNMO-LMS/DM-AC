import React from "react";
import { ArrowLeft } from "lucide-react";

interface Props {
  title: string;
  onBack: () => void;
  actions?: React.ReactNode;
}

/** Vendor Preview jaisa sticky top bar: back arrow, red accent, title, actions. */
export const QualityInspectionHeader: React.FC<Props> = ({ title, onBack, actions }) => (
  <header className="qci-head">
    <div className="flex min-w-0 items-center">
      <button type="button" onClick={onBack} aria-label="Back to quality control" title="Back" className="qci-back">
        <ArrowLeft size={15} />
      </button>
      <span className="qci-accent" />
      <h1>{title}</h1>
    </div>
    <div className="qci-head-actions">{actions}</div>
  </header>
);
