import React from "react";
import { ConfigProvider } from "antd";

/** Single source of truth for Team Chat colors and radii. Change a value here to restyle the whole module. */
export const chatTokens = {
  primary: "#A8101B",
  primaryHover: "#8F0E18",
  primarySoft: "#FCEBEC",
  selected: "#FFF3F2",
  outgoing: "#FFF4F3",
  outgoingBorder: "#F1DDDC",
  surface: "#FFFFFF",
  canvas: "#FAFAFA",
  input: "#F3F5F7",
  chip: "#F5F6F8",
  border: "#E9EBEF",
  divider: "#EEEEEE",
  dark: "#171D2B",
  heading: "#202633",
  text: "#303640",
  muted: "#737B87",
  subtle: "#9CA3AF",
  icon: "#586273",
  sender: "#255A9B",
  online: "#32965B",
  read: "#3693C2",
  wave: "#D7DEE7",
  deletedWidth: "169px",
  deletedFont: "10px",
  metaFont: "8px",
  shimmerBase: "#E9EBEF",
  shimmerLight: "#F7F8FA",
} as const;

const toVar = (key: string) => `--tc-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;

const cssVariables = `:root{${Object.entries(chatTokens)
  .map(([key, value]) => `${toVar(key)}:${value}`)
  .join(";")}}`;

const antdTheme = {
  token: {
    colorPrimary: chatTokens.primary,
    colorText: chatTokens.text,
    colorTextPlaceholder: chatTokens.muted,
    colorBorder: chatTokens.border,
    borderRadius: 9,
    fontFamily: "Inter, sans-serif",
    fontSize: 11,
  },
  components: {
    Skeleton: { gradientFromColor: chatTokens.shimmerBase, gradientToColor: chatTokens.shimmerLight },
  },
};

/** Popups opened from the floating widget must stay inside it, or its outside-click handler closes it. */
const popupContainer = (node?: HTMLElement) => node?.closest<HTMLElement>(".tc-floating") ?? document.body;

export const ChatTheme: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ConfigProvider theme={antdTheme} getPopupContainer={popupContainer}>
    <style>{cssVariables}</style>
    {children}
  </ConfigProvider>
);
