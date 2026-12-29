import React from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
import { PdfSetupPage } from "./PdfSetupPage";
import { MachineSetupPanel } from "./MachineSetupPanel";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { SlidersHorizontal } from "lucide-react";
import setupIcon from "../../assets/setup/setup.svg";
import machineSetupIcon from "../../assets/setup/machine-setup.svg";

type SetupTab = "machines" | "pdf";

function parseTab(raw: string | null): SetupTab {
  return raw === "pdf" ? "pdf" : "machines";
}

export const SetupPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = parseTab(searchParams.get("tab"));
  const { user, loading } = useCurrentUser();
  const isAdminDirector = user?.role === "admin" || user?.role === "director";

  const setTab = (next: SetupTab) => {
    setSearchParams(next === "machines" ? {} : { tab: next }, { replace: true });
  };

  if (!loading && tab === "machines" && !isAdminDirector) {
    return <Navigate to="/settings/setup?tab=pdf" replace />;
  }

  const showMachineSetup = tab === "machines" && isAdminDirector;

  return (
    <DashboardLayout hideHeader>
      <div className="p-6 max-w-[1700px] mx-auto min-h-screen flex flex-col gap-6">
        <TagGatedSection entityType="settings" sectionKey="email_pdf_setup">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-[#BF0B1B] to-[#800000] text-white shadow-md flex items-center justify-center">
              {showMachineSetup ? (
                <img src={setupIcon} alt="" className="w-8 h-8" aria-hidden />
              ) : (
                <SlidersHorizontal className="w-6 h-6" aria-hidden />
              )}
            </div>
            <div>
              <h1 className="text-2xl font-black text-gray-900 tracking-tight">Setup</h1>
              <p className="text-sm text-gray-500">
                Machine work categories and PDF document templates
              </p>
            </div>
          </div>
        </div>

        <div className="flex gap-2 border-b border-gray-200">
          {isAdminDirector && (
            <button
              type="button"
              onClick={() => setTab("machines")}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors ${
                tab === "machines"
                  ? "border-[#A00000] text-[#A00000]"
                  : "border-transparent text-gray-500 hover:text-gray-800"
              }`}
            >
              <img src={machineSetupIcon} alt="" className="w-4 h-4 shrink-0" aria-hidden />
              Machine Setup
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab("pdf")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors ${
              tab === "pdf"
                ? "border-[#A00000] text-[#A00000]"
                : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            PDF Setup
          </button>
        </div>

        {showMachineSetup ? <MachineSetupPanel /> : null}
        {tab === "pdf" ? <PdfSetupPage embedded /> : null}
        </TagGatedSection>
      </div>
    </DashboardLayout>
  );
};

/** Standalone PDF route — same tab, preserves bookmarks. */
export const PdfSetupRedirect: React.FC = () => <Navigate to="/settings/setup?tab=pdf" replace />;
