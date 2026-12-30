import React from "react";
import { ConfigProvider } from "antd";

/** Single source of truth for Team Chat colors and radii. Change a value here to restyle the whole module. */
export const chatTokens = {
  primary: "#A8101B",
  primaryHover: "#8F0E18",
  primarySoft: "#FCEBEC",
  selected: "#FADADD",
  rowHover: "#FDECEE",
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
  metaFont: "9px",
  font: "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif",
  textTitle: "13px",
  textBody: "11px",
  textSmall: "10px",
  textMeta: "9px",
  headerBg: "#EEF0F5",
  listBg: "#FFF5F5",
  listDivider: "#F5E1E2",
  splitter: "#DDE1E9",
  headerBorder: "#DDE1E9",
  hover: "#F4F5F8",
  shade: "rgba(15,23,42,0.06)",
  shadeStrong: "rgba(15,23,42,0.12)",
  fast: "180ms",
  smooth: "260ms",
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
    colorError: chatTokens.primary,
    colorErrorHover: chatTokens.primaryHover,
    colorErrorBg: chatTokens.primarySoft,
    colorText: chatTokens.text,
    colorTextPlaceholder: chatTokens.muted,
    colorBorder: chatTokens.border,
    borderRadius: 9,
    fontFamily: chatTokens.font,
    fontSize: 11,
  },
  components: {
    Splitter: { splitBarSize: 2, splitTriggerSize: 10 },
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
