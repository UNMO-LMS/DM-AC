import * as React from "react";
import { Link } from "react-router-dom";
import "./peelReveal.css";

type Props = {
  theme: "green" | "red" | "blue";
  brand: string;
  amount: string;
  label: string;
  code: string;
  href: string;
  /** purana peel hint, ab use nahi hota */
  hint?: string;
};

export function PeelRevealCard({ theme, brand, amount, label, code, href }: Props) {
  const uid = React.useId().replace(/:/g, "");
  return (
    <Link to={href} className={"pr-gift pr-" + theme} title="Open order">
      <svg className="pr-art" aria-hidden="true" viewBox="-110 -110 220 220">
        <defs>
          <linearGradient id={uid + "a"} x1="0%" x2="84%" y1="25%" y2="80%">
            {["#7fccaa", "#f9f0cb", "#69b6a7", "#fff9c7", "#c0ead7", "#88c69f"].map((color, i) => (
              <stop key={color} offset={i / 5} stopColor={color} />
            ))}
          </linearGradient>
        </defs>
        <g fill="none" stroke={"url(#" + uid + "a)"}>
          {Array.from({ length: 60 }, (_, i) => (
            <ellipse key={i} cx="44" cy="0" rx="58" ry="27" transform={"rotate(" + i * 6 + ")"} strokeWidth=".75" />
          ))}
          {Array.from({ length: 9 }, (_, i) => (
            <circle key={i} r={32 + i * 1.65} strokeWidth=".47" />
          ))}
        </g>
        <path fill={"url(#" + uid + "a)"} d="M0 -28Q0 0 28 0Q0 0 0 28Q0 0 -28 0Q0 0 0 -28" />
      </svg>
      <div className="pr-brand">{brand}</div>
      <div className="pr-amount">{amount}</div>
      <div className="pr-label">{label}</div>
      <div className="pr-number">{code}</div>
    </Link>
  );
}
