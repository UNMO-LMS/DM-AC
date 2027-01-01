import React from "react";
import { Link } from "react-router-dom";
import { ClipboardCheck } from "lucide-react";
import { HeaderNotificationBell } from "../../components/layout/HeaderNotificationBell";
import { ProfileDropdown } from "../../components/layout/ProfileDropdown";

interface Props {
  title: string;
  currentCrumb: string;
  actions?: React.ReactNode;
}

/** Sirf Quality Inspection screen ka compact light header (FormHeroShell baqi forms ke liye waisa hi hai). */
export const QualityInspectionHeader: React.FC<Props> = ({ title, currentCrumb, actions }) => (
  <header className="qci-head">
    <nav aria-label="Breadcrumb" className="qci-crumbs">
      <Link to="/dashboard">Dashboard</Link>
      <span aria-hidden>/</span>
      <Link to="/quality-control">Quality Control</Link>
      <span aria-hidden>/</span>
      <span aria-current="page">{currentCrumb}</span>
    </nav>
    <div className="qci-head-row">
      <div className="flex items-center gap-3 min-w-0">
        <span className="qci-head-icon">
          <ClipboardCheck className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <h1>{title}</h1>
          <p>Record comprehensive inspection details, checklists, and test results.</p>
        </div>
      </div>
      <div className="qci-head-actions">
        {actions}
        <span className="qci-date">
          <span className="qci-date-dot" />
          {new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
        </span>
        <div className="qci-bell">
          <HeaderNotificationBell />
        </div>
        <div className="qci-profile">
          <ProfileDropdown />
        </div>
      </div>
    </div>
  </header>
);
