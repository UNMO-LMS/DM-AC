import React, { createContext, useContext, useRef } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import authBg from "../../assets/auth-bg.jpg";

type AuthTab = "signin" | "signup";

interface AuthShellContextValue {
  direction: number;
}

const AuthShellContext = createContext<AuthShellContextValue | null>(null);

const SPRING_PILL = {
  type: "spring" as const,
  stiffness: 420,
  damping: 32,
  mass: 0.8,
};

const CARD_TRANSITION = {
  layout: {
    type: "spring" as const,
    stiffness: 320,
    damping: 32,
    mass: 0.9,
  },
};

const CONTENT_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const AuthBackground: React.FC = () => (
  <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
    <img
      src={authBg}
      alt=""
      className="h-full w-full object-cover object-center scale-[1.03] blur-[2.5px]"
    />
    <div
      className="absolute inset-0"
      style={{
        background:
          "radial-gradient(circle at center, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.12) 65%, rgba(241,245,249,0.22) 100%)",
      }}
    />
  </div>
);

const AuthTabSwitcher: React.FC<{ activeTab: AuthTab }> = ({ activeTab }) => (
  <div className="relative grid grid-cols-2 rounded-full bg-[#F1F5F9] p-1 w-full">
    <Link
      to="/login"
      className={`relative z-10 flex items-center justify-center h-[34px] rounded-full text-[13px] transition-colors duration-200 ${
        activeTab === "signin"
          ? "text-[#0F172A] font-semibold"
          : "text-[#475569] font-medium hover:text-[#0F172A]"
      }`}
    >
      {activeTab === "signin" && (
        <motion.span
          layoutId="auth-active-tab-pill"
          transition={SPRING_PILL}
          className="absolute inset-0 rounded-full bg-white shadow-[0_1px_3px_rgba(15,23,42,0.08)] -z-10"
        />
      )}
      Sign In
    </Link>
    <Link
      to="/signup"
      className={`relative z-10 flex items-center justify-center h-[34px] rounded-full text-[13px] transition-colors duration-200 ${
        activeTab === "signup"
          ? "text-[#0F172A] font-semibold"
          : "text-[#475569] font-medium hover:text-[#0F172A]"
      }`}
    >
      {activeTab === "signup" && (
        <motion.span
          layoutId="auth-active-tab-pill"
          transition={SPRING_PILL}
          className="absolute inset-0 rounded-full bg-white shadow-[0_1px_3px_rgba(15,23,42,0.08)] -z-10"
        />
      )}
      Sign Up
    </Link>
  </div>
);

/**
 * Persistent layout route shell for /login and /signup so the background,
 * card height morph, and sliding pill tab indicator animate smoothly across routes.
 */
export const AuthRouteShell: React.FC = () => {
  const { pathname } = useLocation();
  const activeTab: AuthTab = pathname.startsWith("/signup") ? "signup" : "signin";
  const prevTabRef = useRef<AuthTab>(activeTab);

  let direction = 0;
  if (prevTabRef.current !== activeTab) {
    direction = activeTab === "signup" ? 1 : -1;
    prevTabRef.current = activeTab;
  }

  return (
    <AuthShellContext.Provider value={{ direction }}>
      <div className="relative min-h-screen w-full flex items-center justify-center overflow-x-hidden font-['Inter',sans-serif] p-4 sm:p-6 bg-[#F4F5F7]">
        <AuthBackground />
        <motion.section
          layout
          transition={CARD_TRANSITION}
          className="relative z-10 box-border flex flex-col items-stretch gap-4 isolate w-full max-w-[448px] p-8 rounded-[24px] bg-white border border-[#E2E8F0] shadow-[0_20px_50px_rgba(15,23,42,0.06),0_4px_12px_rgba(15,23,42,0.03)] overflow-hidden"
        >
          <AuthTabSwitcher activeTab={activeTab} />
          <Outlet />
        </motion.section>
      </div>
    </AuthShellContext.Provider>
  );
};

interface Props {
  headline?: string;
  tagline?: string;
  activeTab?: AuthTab;
  children: React.ReactNode;
}

export const AuthLayout: React.FC<Props> = ({ activeTab, children }) => {
  const shell = useContext(AuthShellContext);

  // Inside persistent AuthRouteShell: animate only the inner form content
  if (shell) {
    const enterX = shell.direction === 0 ? 0 : shell.direction > 0 ? 22 : -22;
    return (
      <motion.div
        key={activeTab ?? "auth-content"}
        initial={{ opacity: 0, x: enterX, y: shell.direction === 0 ? 8 : 0 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={{ duration: 0.28, ease: CONTENT_EASE }}
        className="flex flex-col gap-4"
      >
        {children}
      </motion.div>
    );
  }

  // Standalone fallback (ForgotPassword / ResetPassword)
  return (
    <div className="relative min-h-screen w-full flex items-center justify-center overflow-x-hidden font-['Inter',sans-serif] p-4 sm:p-6 bg-[#F4F5F7]">
      <AuthBackground />
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: CONTENT_EASE }}
        className="relative z-10 box-border flex flex-col items-stretch gap-4 isolate w-full max-w-[448px] p-8 rounded-[24px] bg-white border border-[#E2E8F0] shadow-[0_20px_50px_rgba(15,23,42,0.06),0_4px_12px_rgba(15,23,42,0.03)]"
      >
        {activeTab && <AuthTabSwitcher activeTab={activeTab} />}
        {children}
      </motion.section>
    </div>
  );
};
