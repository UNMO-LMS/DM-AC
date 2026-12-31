import React from "react";

interface Props {
  type: "success" | "error";
  children: React.ReactNode;
}

export const AuthMessage: React.FC<Props> = ({ type, children }) => (
  <div
    className={`mb-4 px-3.5 py-2.5 rounded-[10px] text-[13px] font-medium border ${
      type === "success"
        ? "bg-green-50 text-green-700 border-green-200"
        : "bg-red-50 text-red-700 border-red-200"
    }`}
  >
    {children}
  </div>
);
