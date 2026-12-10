/**
 * Outlook / Thunderbird–safe email primitives.
 * Prefer tables + bgcolor + solid hex + Arial over modern CSS.
 */
import React from "react";

/** Stack that Outlook and Thunderbird always have. */
export const EMAIL_FONT = "Arial, Helvetica, sans-serif";
export const EMAIL_FONT_NARROW = "Arial Narrow, Arial, Helvetica, sans-serif";

export const EMAIL_SAFE_HEAD_CSS = `
  html, body { margin: 0 !important; padding: 0 !important; width: 100% !important; -webkit-text-size-adjust: 100% !important; -ms-text-size-adjust: 100% !important; }
  table, td { mso-table-lspace: 0pt !important; mso-table-rspace: 0pt !important; border-collapse: collapse !important; }
  img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; display: block; }
  body { background-color: #f4f5f8 !important; font-family: Arial, Helvetica, sans-serif !important; }
  .email-container { width: 100% !important; max-width: 680px !important; }
  a { color: inherit; text-decoration: none; }
  a[x-apple-data-detectors] { color: inherit !important; text-decoration: none !important; font-size: inherit !important; font-family: inherit !important; font-weight: inherit !important; line-height: inherit !important; }
  .x-gmail-data-detectors, .x-gmail-data-detectors a, .x-gmail-data-detectors-post { color: inherit !important; text-decoration: none !important; }
  #MessageViewBody a { color: inherit !important; text-decoration: none !important; }
  u + #body a { color: inherit !important; text-decoration: none !important; }
`;

/** Outlook VML header background — only https URLs work; cid: is ignored by Word/Outlook. */
export function outlookHeaderVmlOpen(headerBgUrl: string, width = 680, height = 274): string {
  const useImage = /^https?:\/\//i.test(headerBgUrl);
  const fill = useImage
    ? `<v:fill type="frame" src="${headerBgUrl}" color="#0b0c10" />`
    : `<v:fill type="solid" color="#0b0c10" />`;
  return `<!--[if gte mso 9]>
<v:rect xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false" style="width:${width}px;height:${height}px;">
  ${fill}
  <v:textbox inset="0,0,0,0">
<![endif]-->`;
}

export function outlookHeaderVmlClose(): string {
  return `<!--[if gte mso 9]>
  </v:textbox>
</v:rect>
<![endif]-->`;
}

/** Solid hex alternatives for common rgba() values used in templates. */
export const HEX = {
  white92: "#ebebeb",
  white95: "#f2f2f2",
  black65: "#595959",
  black60: "#666666",
} as const;

type BadgeProps = {
  label: string;
  bg: string;
  color?: string;
};

/** Pill badge as a nested table + bgcolor (Outlook ignores border-radius). */
export function EmailBadge({ label, bg, color = "#FFFFFF" }: BadgeProps) {
  return (
    <table role="presentation" border={0} cellPadding={0} cellSpacing={0} align="right">
      <tr>
        <td
          align="center"
          {...({ bgcolor: bg } as any)}
          style={{
            backgroundColor: bg,
            color,
            fontFamily: EMAIL_FONT,
            fontSize: "12px",
            fontWeight: 700,
            padding: "5px 12px",
            textTransform: "capitalize" as const,
            lineHeight: "16px",
          }}
        >
          {label}
        </td>
      </tr>
    </table>
  );
}

export function priorityBadgeColors(priority: string): { bg: string; color: string } {
  const p = String(priority).toLowerCase();
  if (p === "high") return { bg: "#A00000", color: "#FFFFFF" };
  if (p === "medium") return { bg: "#d97706", color: "#FFFFFF" };
  return { bg: "#16a34a", color: "#FFFFFF" };
}

export function statusBadgeColors(status: string): { bg: string; color: string } {
  const s = String(status).toLowerCase();
  if (s === "completed") return { bg: "#dcfce7", color: "#166534" };
  return { bg: "#ffe4e6", color: "#A00000" };
}

/** Horizontal rule that Outlook renders reliably. */
export function EmailHr({ color = "#A00000", height = 3 }: { color?: string; height?: number }) {
  return (
    <table role="presentation" width="100%" border={0} cellPadding={0} cellSpacing={0}>
      <tr>
        <td
          height={height}
          {...({ bgcolor: color } as any)}
          style={{
            fontSize: 0,
            lineHeight: 0,
            height: `${height}px`,
            backgroundColor: color,
            borderBottom: `${height}px solid ${color}`,
          }}
        >
          &nbsp;
        </td>
      </tr>
    </table>
  );
}

type FooterContactsProps = {
  websiteUrl: string;
  phone: string;
  address: string;
  mapsUrl: string;
  /** Resolved image URLs/CIDs from getImg */
  iconWeb?: string;
  iconPhone?: string;
  iconPin?: string;
};

/**
 * Footer contact row matching design: [globe] site | [phone] tel | [pin] address
 * Uses PNG icons (Outlook-safe). Falls back to unicode symbols if images missing.
 */
export function EmailFooterContacts({
  websiteUrl,
  phone,
  address,
  mapsUrl,
  iconWeb,
  iconPhone,
  iconPin,
}: FooterContactsProps) {
  const siteHref = websiteUrl.startsWith("http") ? websiteUrl : `https://${websiteUrl}`;
  const label = websiteUrl.replace(/^https?:\/\//i, "");

  const Icon = ({ src, fallback, alt }: { src?: string; fallback: string; alt: string }) =>
    src ? (
      <img src={src} alt={alt} width={18} height={18} style={{ width: "18px", height: "18px", display: "block", border: 0 }} />
    ) : (
      <span style={{ fontSize: "16px", lineHeight: "18px", fontFamily: EMAIL_FONT }}>{fallback}</span>
    );

  return (
    <table role="presentation" width="100%" border={0} cellPadding={0} cellSpacing={0}>
      <tr>
        <td width="36%" valign="middle" style={{ paddingBottom: "4px" }}>
          <table role="presentation" border={0} cellPadding={0} cellSpacing={0}>
            <tr>
              <td valign="middle" style={{ paddingRight: "8px" }}>
                <Icon src={iconWeb} fallback="🌐" alt="" />
              </td>
              <td
                valign="middle"
                style={{
                  fontFamily: EMAIL_FONT,
                  fontSize: "13px",
                  fontWeight: 500,
                  color: "#000000",
                }}
              >
                <a href={siteHref} target="_blank" rel="noopener noreferrer" style={{ color: "#000000", textDecoration: "none" }}>
                  {label}
                </a>
              </td>
            </tr>
          </table>
        </td>

        <td width="28%" valign="middle" align="center" style={{ paddingBottom: "4px" }}>
          <table role="presentation" border={0} cellPadding={0} cellSpacing={0} align="center">
            <tr>
              <td valign="middle" style={{ paddingRight: "8px" }}>
                <Icon src={iconPhone} fallback="📞" alt="" />
              </td>
              <td
                valign="middle"
                style={{
                  fontFamily: EMAIL_FONT,
                  fontSize: "13px",
                  fontWeight: 500,
                  color: "#000000",
                }}
              >
                <a
                  href={`https://wa.me/${phone.replace(/[^\d]/g, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: "#000000", textDecoration: "none" }}
                >
                  {phone}
                </a>
              </td>
            </tr>
          </table>
        </td>

        <td width="36%" valign="middle" align="right" style={{ paddingBottom: "4px" }}>
          <table role="presentation" border={0} cellPadding={0} cellSpacing={0} align="right">
            <tr>
              <td valign="top" style={{ paddingRight: "8px", paddingTop: "1px" }}>
                <Icon src={iconPin} fallback="📍" alt="" />
              </td>
              <td
                valign="middle"
                style={{
                  fontFamily: EMAIL_FONT,
                  fontSize: "12px",
                  fontWeight: 500,
                  color: "#000000",
                  lineHeight: "1.3",
                  textAlign: "left",
                }}
              >
                <a href={mapsUrl} target="_blank" rel="noopener noreferrer" style={{ color: "#000000", textDecoration: "none" }}>
                  {address}
                </a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  );
}

/** MSO conditional open/close wrappers as raw HTML. */
export const msoOpen = (html: string) =>
  `<!--[if gte mso 9]>${html}<![endif]-->`;
export const msoClose = (html: string) =>
  `<!--[if gte mso 9]>${html}<![endif]-->`;
