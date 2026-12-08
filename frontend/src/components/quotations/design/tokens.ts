import type { ThemeConfig } from "antd";

/** Single source of truth for the quotation design. */
export const tokens = {
  color: {
    primary: "#A00000",
    primarySoft: "#FDF0F0",
    bg: "#F8FAFC",
    surface: "#FFFFFF",
    border: "#E2E8F0",
    text: "#0B0B0B",
    textMuted: "#64748B",
  },
  radius: { sm: 8, md: 10, lg: 14 },
  space: { sm: 8, md: 16, lg: 24 },
  font: "Inter, sans-serif",
} as const;

export const antdTheme: ThemeConfig = {
  token: {
    colorPrimary: tokens.color.primary,
    colorBgLayout: tokens.color.bg,
    colorBgContainer: tokens.color.surface,
    colorBorder: tokens.color.border,
    colorText: tokens.color.text,
    colorTextSecondary: tokens.color.textMuted,
    borderRadius: tokens.radius.md,
    fontFamily: tokens.font,
    controlHeight: 44,
  },
};

export const cssVars = {
  "--q-primary": tokens.color.primary,
  "--q-primary-soft": tokens.color.primarySoft,
  "--q-bg": tokens.color.bg,
  "--q-surface": tokens.color.surface,
  "--q-border": tokens.color.border,
  "--q-text-muted": tokens.color.textMuted,
  "--q-radius": `${tokens.radius.lg}px`,
} as Record<string, string>;
