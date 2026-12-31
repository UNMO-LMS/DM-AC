/**
 * Design tokens for the Support page. Change a value here and the whole page follows.
 * Sizes are the spec's screenshot measurements scaled up by about 1.2 so text stays readable.
 */
import type { ThemeConfig } from "antd";

export const supportColors = {
  primary: "#A8101B",
  primaryHover: "#8F0E18",
  primaryActive: "#780B14",
  heading: "#202633",
  text: "#303640",
  secondary: "#737B87",
  placeholder: "#858B95",
  icon: "#586273",
  background: "#FFFFFF",
  footer: "#F9FAFB",
  border: "#E9EBEF",
  divider: "#EEEEEE",
  iconBg: "#FFF0EF",
  optionActive: "#FFF0F1",
} as const;

export const supportSize = {
  font: 11,
  fontSmall: 10,
  control: 30,
  option: 28,
  radius: 7,
  labelColumn: 240,
  labelColumnTablet: 180,
  textarea: 170,
  rowGap: 16,
} as const;

/** CSS variables so Tailwind classes read the same tokens as Ant Design. */
export const supportCssVars = {
  "--sp-primary": supportColors.primary,
  "--sp-heading": supportColors.heading,
  "--sp-text": supportColors.text,
  "--sp-secondary": supportColors.secondary,
  "--sp-icon": supportColors.icon,
  "--sp-bg": supportColors.background,
  "--sp-footer": supportColors.footer,
  "--sp-border": supportColors.border,
  "--sp-divider": supportColors.divider,
  "--sp-icon-bg": supportColors.iconBg,
} as Record<string, string>;

export const supportTheme: ThemeConfig = {
  token: {
    colorPrimary: supportColors.primary,
    colorError: supportColors.primary,
    colorText: supportColors.text,
    colorTextHeading: supportColors.heading,
    colorTextSecondary: supportColors.secondary,
    colorTextPlaceholder: supportColors.placeholder,
    colorBorder: supportColors.border,
    colorSplit: supportColors.divider,
    colorBgContainer: supportColors.background,
    fontFamily: "Inter, system-ui, sans-serif",
    fontSize: supportSize.font,
    fontSizeSM: supportSize.fontSmall,
    fontSizeLG: supportSize.font,
    controlHeight: supportSize.control,
    borderRadius: supportSize.radius,
    borderRadiusLG: supportSize.radius,
    borderRadiusSM: supportSize.radius,
    boxShadowSecondary: "0 3px 8px rgba(15,23,42,0.08), 0 1px 2px rgba(15,23,42,0.04)",
  },
  components: {
    Select: {
      borderRadiusSM: 0, // square highlight row, as in the spec
      optionActiveBg: supportColors.optionActive,
      optionSelectedBg: supportColors.optionActive,
      optionSelectedFontWeight: 400,
      optionHeight: supportSize.option,
      optionFontSize: supportSize.font,
      optionPadding: "5px 8px",
    },
    Button: {
      colorPrimaryHover: supportColors.primaryHover,
      colorPrimaryActive: supportColors.primaryActive,
      fontWeight: 600,
      primaryShadow: "none",
      defaultShadow: "none",
    },
    Form: {
      itemMarginBottom: supportSize.rowGap,
      labelColor: supportColors.text,
      labelFontSize: supportSize.font,
    },
  },
};
