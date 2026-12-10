import React, { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import heroBg from "../../assets/hero-bg.png";
import { ProfileDropdown } from "../layout/ProfileDropdown";
import { HeaderNotificationBell } from "../layout/HeaderNotificationBell";
import { Link } from "react-router-dom";


export interface HeroBreadcrumb {
  label: string;
  href?: string;
}

export interface HeroStep {
  /** DOM id of the FormSection this step scrolls to. */
  id: string;
  label: string;
}

interface FormHeroShellProps {
  /** Last crumb renders red (current page). */
  breadcrumbs: HeroBreadcrumb[];
  title: React.ReactNode;
  subtitle: string;
  /** Pill buttons rendered in the hero, before the date + profile. */
  headerActions?: React.ReactNode;
  /** When provided, a numbered step indicator (scroll-spy) renders in the hero. */
  steps?: HeroStep[];
  linkage?: React.ReactNode;
  children: React.ReactNode;
  historyEntityType?: string;
  historyEntityId?: number | null;
}

/** Shared "frosted pill" style for hero header buttons. */
export const heroPillClass =
  "flex items-center justify-center gap-2 text-[13px] sm:text-[14px] font-medium text-white px-3 sm:px-4 py-2 sm:py-2.5 bg-black/40 border border-gray-700 backdrop-blur-md rounded-full shadow-lg hover:bg-black/60 transition-colors whitespace-nowrap shrink-0";

/**
 * The full create/edit page chrome: dark hero banner (breadcrumb, + icon,
 * title, right-side pills) + overlapping white card container. Reused
 * by the Quotation form to match the Customer/Vendor pages exactly.
 */
export const FormHeroShell: React.FC<FormHeroShellProps> = ({
  breadcrumbs,
  title,
  subtitle,
  headerActions,
  steps,
  linkage,
  children,
  historyEntityType: _historyEntityType,
  historyEntityId: _historyEntityId,
}) => {
  const [scrollProgress, setScrollProgress] = useState(0);
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    const wrapper = document.getElementById("entity-form-wrapper");
    const scrollContainer = wrapper?.closest(".overflow-y-auto") || window;

    const handleScroll = () => {
      let scrollTop: number, docHeight: number, winHeight: number;
      let containerTop = 0;
      if (scrollContainer === window) {
        scrollTop = window.scrollY || document.documentElement.scrollTop;
        docHeight = document.documentElement.scrollHeight;
        winHeight = window.innerHeight;
      } else {
        const el = scrollContainer as HTMLElement;
        scrollTop = el.scrollTop;
        docHeight = el.scrollHeight;
        winHeight = el.clientHeight;
        containerTop = el.getBoundingClientRect().top;
      }
      if (docHeight > winHeight) {
        setScrollProgress(Math.min(100, Math.max(0, (scrollTop / (docHeight - winHeight)) * 100)));
      } else {
        setScrollProgress(0);
      }

      // Scroll-spy: the active step is the last section whose top has crossed
      // a reference line a little below the top of the scroll viewport.
      if (steps && steps.length) {
        const threshold = containerTop + 220;
        let active = 0;
        steps.forEach((s, i) => {
          const el = document.getElementById(s.id);
          if (el && el.getBoundingClientRect().top <= threshold) active = i;
        });
        setActiveStep(active);
      }
    };

    scrollContainer.addEventListener("scroll", handleScroll);
    handleScroll();
    return () => scrollContainer.removeEventListener("scroll", handleScroll);
  }, [steps]);

  const scrollToStep = (id: string) => {
    const wrapper = document.getElementById("entity-form-wrapper");
    const container = wrapper?.closest(".overflow-y-auto") as HTMLElement | null;
    const el = document.getElementById(id);
    if (!el) return;
    if (container) {
      const top =
        el.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop - 24;
      container.scrollTo({ top, behavior: "smooth" });
    } else {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div id="entity-form-wrapper" className="flex flex-col min-h-full pb-8 relative bg-[#F8FAFC] overflow-x-clip max-w-full">
      {/* Scroll progress bar */}
      <div className="fixed top-0 left-0 right-0 h-1.5 z-[9999] bg-transparent pointer-events-none w-full">
        <div
          className="h-full transition-all duration-150 ease-out"
          style={{ width: `${scrollProgress}%`, background: "linear-gradient(to right, #ffffff, #dc2626)" }}
        />
      </div>

      {/* Hero banner */}
      <div className="absolute top-0 left-0 right-0 h-[320px] bg-black text-white z-0 w-full overflow-hidden">
        <div
          className="absolute inset-0 bg-cover bg-center z-0"
          style={{ backgroundImage: `url(${heroBg})`, opacity: 1 }}
        />
        <div
          className="absolute inset-0 z-10 pointer-events-none"
          style={{ background: "linear-gradient(182.47deg, #000000 49.08%, rgba(0, 0, 0, 0) 84.11%)" }}
        />
      </div>

      <div className="relative z-10 w-full flex flex-col min-h-full max-w-full">
        <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 pt-4 sm:pt-6 flex flex-col justify-start gap-4 sm:gap-8">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 w-full">
            {/* Title block */}
            <div className="flex flex-col items-start min-w-0">
              <div className="flex items-center text-[11px] font-bold tracking-widest uppercase text-gray-400 gap-2 mb-2 flex-wrap">
                {breadcrumbs.map((c, i) => {
                  const last = i === breadcrumbs.length - 1;
                  return (
                    <span key={i} className="flex items-center gap-2">
                      {i > 0 && <span className="text-gray-600 opacity-50 text-[10px]">&gt;</span>}
                      {last ? (
                        <span className="text-red-500">{c.label}</span>
                      ) : c.href ? (
                        <Link to={c.href} className="hover:text-gray-300 transition-colors cursor-pointer">
                          {c.label}
                        </Link>
                      ) : (
                        <span>{c.label}</span>
                      )}
                    </span>
                  );
                })}
              </div>

              <div className="flex items-center gap-3.5 min-w-0 max-w-full">
                <div className="w-8 h-8 flex items-center justify-center rounded-full border border-red-500 text-red-500 flex-shrink-0">
                  <Plus className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h1 className="text-[20px] sm:text-[24px] font-bold text-white leading-tight truncate">{title}</h1>
                  <p className="text-[13px] text-gray-400 mt-0.5 truncate">{subtitle}</p>
                </div>
              </div>
            </div>

            {/* Right pills — actions, date, notification, profile */}
            <div className="relative z-40 flex items-center gap-2 sm:gap-3 max-w-full flex-wrap justify-start lg:justify-end">
              {headerActions && (
                <div className="flex items-center gap-2 flex-wrap max-w-full">
                  {headerActions}
                </div>
              )}
              <div className="hidden xl:flex items-center justify-center text-[13px] font-medium text-white px-3.5 py-2 bg-black/40 border border-gray-700 backdrop-blur-md rounded-full shadow-lg shrink-0">
                <span className="w-2 h-2 rounded-full bg-[#6EE7B7] mr-2" />
                {new Date().toLocaleDateString("en-US", {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                })}
              </div>
              <HeaderNotificationBell />
              <div className="bg-black/40 border border-gray-700 backdrop-blur-md rounded-full relative z-40 shrink-0">
                <ProfileDropdown />
              </div>
            </div>
          </div>

          {/* Step indicator (scroll-spy) */}
          {steps && steps.length > 0 && (
            <div className="ml-0 sm:ml-12 mr-0 sm:mr-6 mt-4 mb-2 relative z-0">
              <div className="flex items-start">
                {steps.map((s, i) => {
                  const done = i < activeStep;
                  const active = i === activeStep;
                  return (
                    <div key={s.id} className="flex-1 flex flex-col items-center relative">
                      {i > 0 && (
                        <div
                          className="absolute top-[15px] right-1/2 left-0 h-[3px] rounded-full"
                          style={{ background: i <= activeStep ? "#A00000" : "rgba(255,255,255,0.2)" }}
                        />
                      )}
                      {i < steps.length - 1 && (
                        <div
                          className="absolute top-[15px] left-1/2 right-0 h-[3px] rounded-full"
                          style={{ background: i < activeStep ? "#A00000" : "rgba(255,255,255,0.2)" }}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => scrollToStep(s.id)}
                        className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-bold transition-colors ${done
                            ? "bg-[#A00000] text-white"
                            : active
                              ? "bg-white text-[#A00000] ring-2 ring-[#A00000]"
                              : "bg-white text-gray-400"
                          }`}
                      >
                        {i + 1}
                      </button>
                      <button
                        type="button"
                        onClick={() => scrollToStep(s.id)}
                        className={`mt-2 text-[12px] font-semibold transition-colors ${done || active ? "text-white" : "text-gray-400"
                          }`}
                      >
                        {s.label}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {linkage && (
            <div className="ml-0 sm:ml-12 mr-0 sm:mr-6 mt-4 relative z-20 min-w-0 max-w-full">
              {linkage}
            </div>
          )}
        </div>

        {/* Spacer so cards overlap the hero like the customer page */}
        <div className={`w-full ${steps && steps.length ? "h-[48px]" : linkage ? "h-[20px]" : "h-[96px]"}`} />

        {/* Card container */}
        <div className={`max-w-[1600px] w-full mx-auto px-4 sm:px-6 flex flex-col gap-4 sm:gap-6 ${linkage ? "mt-1 sm:mt-2" : "mt-4 sm:mt-8"}`}>{children}</div>
      </div>
    </div>
  );
};
