import type { ThemeConfig } from "antd";

/** Single source of truth for the quotation design. */
export const tokens = {
  color: {
    primary: "#A00000",
    primarySoft: "#FDF0F0",
    bg: "#F8FAFC",
    surface: "#FFFFFF",
    border: "#CBD5E1",
    borderHover: "#94A3B8",
    text: "#0F172A",
    textMuted: "#475569",
    placeholder: "#64748B",
    disabledBg: "#F1F5F9",
    error: "#DC2626",
  },
  radius: { sm: 5, md: 6, lg: 10 },
  space: { sm: 8, md: 16, lg: 24 },
  font: "Inter, sans-serif",
  /** One size for every control: label 13, value 15, hint 12. */
  size: { control: 44, value: 14, label: 12, hint: 11, option: 36 },
  /** Add Catalogue Item card: ek jagah se sab sizes (floating-label field 58px). */
  field: { height: 58, gap: 12, pad: 20, radius: 8, button: 44 },
} as const;

export const antdTheme: ThemeConfig = {
  token: {
    colorPrimary: tokens.color.primary,
    colorError: tokens.color.error,
    colorBgLayout: tokens.color.bg,
    colorBgContainer: tokens.color.surface,
    colorBorder: tokens.color.border,
    colorText: tokens.color.text,
    colorTextSecondary: tokens.color.textMuted,
    colorTextPlaceholder: tokens.color.placeholder,
    colorBgContainerDisabled: tokens.color.disabledBg,
    colorTextDisabled: tokens.color.textMuted,
    borderRadius: tokens.radius.md,
    fontFamily: tokens.font,
    fontSize: tokens.size.value,
    fontSizeSM: 12,
    fontSizeLG: 16,
    fontSizeHeading4: 20,
    fontSizeHeading5: 16,
    fontWeightStrong: 600,
    lineHeight: 1.5714285714285714,
    lineHeightHeading5: 1.5,
    controlHeight: tokens.size.control,
    controlHeightLG: tokens.size.control,
    controlOutlineWidth: 3,
  },
  components: {
    Input: {
      paddingInline: 14,
      hoverBorderColor: tokens.color.borderHover,
      activeBorderColor: tokens.color.primary,
      activeShadow: "0 0 0 3px rgba(160, 0, 0, 0.12)",
    },
    Select: {
      optionHeight: tokens.size.option,
      optionFontSize: tokens.size.value,
      optionSelectedBg: tokens.color.primarySoft,
      optionSelectedColor: tokens.color.primary,
      optionSelectedFontWeight: 600,
      hoverBorderColor: tokens.color.borderHover,
      activeBorderColor: tokens.color.primary,
      activeOutlineColor: "rgba(160, 0, 0, 0.12)",
    },
    DatePicker: {
      hoverBorderColor: tokens.color.borderHover,
      activeBorderColor: tokens.color.primary,
      activeShadow: "0 0 0 3px rgba(160, 0, 0, 0.12)",
    },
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
  "--q-field-h": `${tokens.field.height}px`,
  "--q-gap": `${tokens.field.gap}px`,
  "--q-pad": `${tokens.field.pad}px`,
  "--q-field-r": `${tokens.field.radius}px`,
  "--q-btn-h": `${tokens.field.button}px`,
} as Record<string, string>;
