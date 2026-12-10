import React from "react";
import { AuthBrandPanel } from "./AuthBrandPanel";

interface Props {
  headline: string;
  tagline: string;
  children: React.ReactNode;
}

export const AuthLayout: React.FC<Props> = ({ headline, tagline, children }) => {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gray-50 font-sans p-4 md:p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 rounded-[24px] overflow-hidden shadow-[0_10px_40px_rgba(0,0,0,0.08)] border border-black/5 bg-white my-6">
        <AuthBrandPanel headline={headline} tagline={tagline} />
        <div className="bg-white p-8 sm:p-10 flex flex-col justify-center">{children}</div>
      </div>
    </div>
  );
};
