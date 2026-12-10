import React from "react";

interface Props {
  type: "success" | "error";
  children: React.ReactNode;
}

export const AuthMessage: React.FC<Props> = ({ type, children }) => (
  <div
    className={`mb-4 p-3.5 rounded-2xl text-sm font-semibold ${
      type === "success" ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
    }`}
  >
    {children}
  </div>
);
