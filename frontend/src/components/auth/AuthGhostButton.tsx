import React from "react";
import { Link } from "react-router-dom";

interface Props {
  /** When provided, renders a react-router Link (preserves SPA navigation). */
  to?: string;
  onClick?: () => void;
  children: React.ReactNode;
}

const CLASS =
  "flex w-full items-center justify-center h-11 rounded-full border-2 border-[#A00000] text-[#A00000] font-medium text-sm transition-colors hover:bg-[#A00000] hover:text-white active:scale-[0.98]";

export const AuthGhostButton: React.FC<Props> = ({ to, onClick, children }) => {
  if (to) {
    return (
      <Link to={to} onClick={onClick} className={CLASS}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={CLASS}>
      {children}
    </button>
  );
};
