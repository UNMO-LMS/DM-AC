import React from "react";
import siLogo from "../../assets/si-logo.png";

interface Props {
  headline: string;
  tagline: string;
}

export const AuthBrandPanel: React.FC<Props> = ({ headline, tagline }) => {
  return (
    <div className="relative bg-[#7A0000] p-10 flex-col justify-between overflow-hidden hidden md:flex">
      {/* Soft drifting decorative shapes (pure CSS) */}
      <div className="absolute w-56 h-56 rounded-full bg-[#8C1414]/60 -top-16 -left-16 animate-drift" />
      <div className="absolute w-40 h-40 rounded-full bg-[#5C0000]/60 bottom-10 -right-10 animate-drift-reverse" />
      <div className="absolute w-24 h-24 rounded-full bg-white/5 top-1/2 -left-6 animate-drift" />

      <div className="relative z-10">
        <img src={siLogo} alt="Strategic Innovations" className="h-9 w-auto object-contain" />
      </div>

      <div className="relative z-10">
        <h2 className="text-white text-2xl font-semibold mb-2 leading-snug">{headline}</h2>
        <p className="text-[#F3D9D9] text-sm leading-relaxed max-w-xs">{tagline}</p>
      </div>

      <div className="relative z-10 flex gap-1.5">
        <span className="w-5 h-1 rounded-full bg-white" />
        <span className="w-1 h-1 rounded-full bg-[#C97C7C]" />
        <span className="w-1 h-1 rounded-full bg-[#C97C7C]" />
      </div>
    </div>
  );
};
