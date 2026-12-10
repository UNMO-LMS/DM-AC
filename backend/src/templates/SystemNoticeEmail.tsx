import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  COMPANY_ADDRESS,
  COMPANY_MAPS_URL,
  COMPANY_PHONE,
  COMPANY_WEBSITE,
} from "../constants/company";
import {
  EMAIL_SAFE_HEAD_CSS,
  EmailFooterContacts,
  outlookHeaderVmlOpen,
  outlookHeaderVmlClose,
  statusBadgeColors,
} from "./emailSafe";

export interface SystemNoticeDetailRow {
  label: string;
  value: string;
  isStatus?: boolean;
  isPriority?: boolean;
  isLink?: boolean;
}

export interface SystemNoticeEmailProps {
  dateRangeLabel?: string;
  revDate?: string;
  mainTitle?: string;
  title: string;
  greeting?: string;
  subtitle?: string;
  detailRows?: SystemNoticeDetailRow[];
  bodyHtml?: string;
  imageAssets?: Record<string, string>;
  websiteUrl?: string;
  phone?: string;
  address?: string;
}

export const SystemNoticeEmail: React.FC<SystemNoticeEmailProps> = ({
  dateRangeLabel = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }),
  revDate = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "2-digit" }),
  mainTitle = "SYSTEM NOTIFICATION",
  title,
  greeting = "Hello,",
  subtitle = "Please review the notification details below.",
  detailRows = [],
  bodyHtml,
  imageAssets = {},
  websiteUrl = COMPANY_WEBSITE,
  phone = COMPANY_PHONE,
  address = COMPANY_ADDRESS,
}) => {
  const getImg = (name: string, fallback: string) => imageAssets[name] || fallback;

  const headerBgUrl = getImg("Header.png", "images/Header.png");
  const siWatermarkUrl = getImg("strategic-watermark.png", "images/strategic-watermark.png");
  const dottedWatermarkUrl = getImg("dotted-watermark.png", "images/dotted-watermark.png");

  // Format main title into two lines if space exists
  const titleParts = mainTitle.trim().split(" ");
  const mainLine1 = titleParts[0] || "SYSTEM";
  const mainLine2 = titleParts.slice(1).join(" ") || "NOTICE";

  return (
    <html xmlns="http://www.w3.org/1999/xhtml" {...({ "xmlns:v": "urn:schemas-microsoft-com:vml", "xmlns:o": "urn:schemas-microsoft-com:office:office" } as any)}>
      <head>
        <meta httpEquiv="Content-Type" content="text/html; charset=UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="x-apple-disable-message-reformatting" />
        <meta name="format-detection" content="telephone=no,address=no,email=no,date=no,url=no" />
        <title>{title}</title>
        <div
          dangerouslySetInnerHTML={{
            __html: `<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->`,
          }}
        />
        <style
          dangerouslySetInnerHTML={{
            __html: EMAIL_SAFE_HEAD_CSS,
          }}
        />
      </head>
      <body id="body" style={{ margin: 0, padding: 0, backgroundColor: "#f4f5f8", width: "100%" }}>
        {/* Hidden Pre-header Preview Text */}
        <div
          style={{
            display: "none",
            fontSize: "1px",
            color: "#ffffff",
            lineHeight: "1px",
            maxHeight: "0px",
            maxWidth: "0px",
            opacity: 0,
            overflow: "hidden",
          }}
        >
          {mainTitle} — {title}
          &nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;
        </div>

        {/* Outer Background Wrapper */}
        <table
          role="presentation"
          width="100%"
          border={0}
          cellPadding={0}
          cellSpacing={0}
          style={{ backgroundColor: "#f4f5f8", margin: 0, padding: "20px 0", width: "100%" }}
        >
          <tr>
            <td align="center" style={{ padding: "0 8px" }}>
              <div
                dangerouslySetInnerHTML={{
                  __html: `<!--[if mso]><table role="presentation" width="680" align="center" border="0" cellpadding="0" cellspacing="0"><tr><td width="680"><![endif]-->`,
                }}
              />
              {/* Main Card Container */}
              <table
                role="presentation"
                className="email-container"
                width={680}
                border={0}
                cellPadding={0}
                cellSpacing={0}
                {...({ bgcolor: "#ffffff" } as any)}
                style={{
                  width: "680px",
                  maxWidth: "680px",
                  backgroundColor: "#ffffff",
                  border: "1px solid #e2e8f0",
                  margin: "0 auto",
                }}
              >
                {/* 1. Header Hero Banner */}
                <tr>
                  <td
                    {...({ background: headerBgUrl } as any)}
                    {...({ bgcolor: "#0b0c10" } as any)}
                    width={680}
                    height={274}
                    style={{
                      padding: 0,
                      backgroundColor: "#0b0c10",
                      backgroundImage: `url(${headerBgUrl})`,
                      backgroundRepeat: "no-repeat",
                      backgroundSize: "680px 274px",
                      backgroundPosition: "center top",
                      width: "680px",
                      height: "274px",
                    }}
                  >
                    {/* Outlook VML Background Wrapper */}
                    <div
                      dangerouslySetInnerHTML={{
                        __html: outlookHeaderVmlOpen(headerBgUrl),
                      }}
                    />

                    {/* Live Header Content Table */}
                    <table
                      role="presentation"
                      width="100%"
                      border={0}
                      cellPadding={0}
                      cellSpacing={0}
                      style={{ width: "680px", height: "274px" }}
                    >
                      {/* Top Row: SI Logo */}
                      <tr style={{ height: "65px" }}>
                        <td valign="top" style={{ padding: "24px 0 0 36px" }}>
                          <a
                            href="https://strategic-innovations.co.uk/"
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ textDecoration: "none", display: "inline-block" }}
                          >
                            <img
                              src={getImg("si-logo.png", "images/si-logo.png")}
                              alt="Strategic Innovations"
                              height={42}
                              style={{ height: "42px", width: "auto", display: "block", border: 0 }}
                            />
                          </a>
                        </td>
                      </tr>

                      {/* Middle Row: Title & Subtitle */}
                      <tr>
                        <td valign="top" style={{ padding: "0 36px" }}>
                          <div
                            style={{
                              fontFamily: "Arial Narrow, Arial, Helvetica, sans-serif",
                              fontSize: "36px",
                              fontWeight: 700,
                              lineHeight: "1.1",
                              color: "#FFFFFF",
                              textTransform: "uppercase",
                              letterSpacing: "0.5px",
                            }}
                          >
                            {mainLine1}
                            <span style={{ color: "#c8102e", display: "block" }}>{mainLine2}</span>
                          </div>
                          <p
                            style={{
                              fontFamily: "Arial, Helvetica, sans-serif",
                              fontSize: "14px",
                              fontWeight: 400,
                              color: "#ebebeb",
                              margin: "8px 0 0 0",
                              maxWidth: "380px",
                              lineHeight: "1.4",
                            }}
                          >
                            {subtitle}
                          </p>
                        </td>
                      </tr>

                      {/* Bottom Row: Calendar Box */}
                      <tr style={{ height: "65px" }}>
                        <td valign="bottom" align="right" style={{ padding: "0 36px 20px 0" }}>
                          <table role="presentation" border={0} cellPadding={0} cellSpacing={0}>
                            <tr>
                              <td valign="middle" style={{ paddingRight: "10px" }}>
                                <img
                                  src={getImg("header-calender.png", "images/header-calender.png")}
                                  alt=""
                                  width={42}
                                  height={42}
                                  style={{ width: "42px", height: "42px", display: "block", border: 0 }}
                                />
                              </td>
                              <td valign="middle" align="left">
                                <div
                                  style={{
                                    fontFamily: "Arial, Helvetica, sans-serif",
                                    fontSize: "16px",
                                    fontWeight: 600,
                                    color: "#FFFFFF",
                                    lineHeight: "1.2",
                                  }}
                                >
                                  Reporting Period
                                </div>
                                <div
                                  style={{
                                    fontFamily: "Arial, Helvetica, sans-serif",
                                    fontSize: "13px",
                                    fontWeight: 400,
                                    color: "#f2f2f2",
                                    marginTop: "2px",
                                  }}
                                >
                                  {dateRangeLabel}
                                </div>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    <div
                      dangerouslySetInnerHTML={{
                        __html: outlookHeaderVmlClose(),
                      }}
                    />
                  </td>
                </tr>

                {/* 2. Main Body Container with Watermarks */}
                <tr>
                  <td
                    {...({ bgcolor: "#ffffff" } as any)}
                    style={{
                      padding: "28px 36px 28px 36px",
                      backgroundColor: "#ffffff",
                      backgroundImage: `url('${siWatermarkUrl}'), url('${dottedWatermarkUrl}'), url('${dottedWatermarkUrl}')`,
                      backgroundRepeat: "no-repeat, no-repeat, no-repeat",
                      backgroundPosition: "right -10px top 15px, left -50px bottom 100px, right -50px bottom -100px",
                      backgroundSize: "280px auto, 220px auto, 240px auto",
                    }}
                  >
                    {/* Greeting Box */}
                    <div style={{ marginBottom: "24px" }}>
                      <div style={{ marginBottom: "6px" }}>
                        <span
                          style={{
                            fontFamily: "Arial, Helvetica, sans-serif",
                            fontSize: "18px",
                            fontWeight: 700,
                            color: "#000000",
                            borderBottom: "3px solid #A00000",
                            paddingBottom: "2px",
                            display: "inline-block",
                            lineHeight: "22px",
                          }}
                        >
                          {greeting}
                        </span>
                      </div>
                      <p
                        style={{
                          margin: "10px 0 0 0",
                          fontFamily: "Arial, Helvetica, sans-serif",
                          fontSize: "15px",
                          fontWeight: 500,
                          lineHeight: "22px",
                          color: "#595959",
                          maxWidth: "500px",
                        }}
                      >
                        Please take note of the following operational notice that requires executive attention.
                      </p>
                    </div>

                    {/* Section: Activity Details Table */}
                    <div style={{ marginBottom: "28px" }}>
                      <table
                        role="presentation"
                        width="100%"
                        border={0}
                        cellPadding={0}
                        cellSpacing={0}
                        style={{ marginBottom: "16px" }}
                      >
                        <tr>
                          <td width={45} valign="middle">
                            <img
                              src={getImg("task-details-header.png", "images/task-details-header.png")}
                              alt=""
                              width={45}
                              height={45}
                              style={{ width: "45px", height: "45px", display: "block", border: 0 }}
                            />
                          </td>
                          <td valign="middle" style={{ paddingLeft: "14px", whiteSpace: "nowrap" }}>
                            <span
                              style={{
                                fontFamily: "Arial, Helvetica, sans-serif",
                                fontSize: "18px",
                                fontWeight: 700,
                                color: "#000000",
                              }}
                            >
                              {title}
                            </span>
                          </td>
                          <td valign="middle" style={{ width: "100%", paddingLeft: "18px" }}>
                            <div style={{ borderBottom: "3px solid #A00000", width: "100%" }} />
                          </td>
                        </tr>
                      </table>

                      {/* Details Table with Black Table Header matching Reference */}
                      {detailRows.length > 0 ? (
                        <table
                          role="presentation"
                          width="100%"
                          border={0}
                          cellPadding={0}
                          cellSpacing={0}
                          style={{
                            border: "1px solid #e5e7eb",
                            backgroundColor: "#FFFFFF",
                            borderCollapse: "collapse",
                          }}
                        >
                          <thead>
                            <tr style={{ backgroundColor: "#000000" }}>
                              <th
                                align="left"
                                style={{
                                  padding: "10px 14px",
                                  fontFamily: "Arial Narrow, Arial, sans-serif",
                                  fontSize: "13px",
                                  fontWeight: 700,
                                  color: "#FFFFFF",
                                  textTransform: "uppercase",
                                  letterSpacing: "0.5px",
                                  width: "35%",
                                  borderBottom: "2px solid #A00000",
                                }}
                              >
                                Property
                              </th>
                              <th
                                align="left"
                                style={{
                                  padding: "10px 14px",
                                  fontFamily: "Arial Narrow, Arial, sans-serif",
                                  fontSize: "13px",
                                  fontWeight: 700,
                                  color: "#FFFFFF",
                                  textTransform: "uppercase",
                                  letterSpacing: "0.5px",
                                  borderBottom: "2px solid #A00000",
                                }}
                              >
                                Value / Details
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {detailRows.map((row, idx) => {
                              const bg = idx % 2 === 0 ? "#ffffff" : "#f9fafb";
                              const statusClr = row.isStatus ? statusBadgeColors(row.value) : null;
                              return (
                                <tr key={idx} style={{ backgroundColor: bg }}>
                                  <td
                                    style={{
                                      padding: "10px 14px",
                                      fontFamily: "Arial, Helvetica, sans-serif",
                                      fontSize: "13px",
                                      fontWeight: 600,
                                      color: "#4b5563",
                                      borderBottom: "1px solid #f3f4f6",
                                      verticalAlign: "top",
                                    }}
                                  >
                                    {row.label}
                                  </td>
                                  <td
                                    style={{
                                      padding: "10px 14px",
                                      fontFamily: "Arial, Helvetica, sans-serif",
                                      fontSize: "13px",
                                      fontWeight: 600,
                                      color: "#111827",
                                      borderBottom: "1px solid #f3f4f6",
                                      verticalAlign: "top",
                                    }}
                                  >
                                    {statusClr ? (
                                      <span
                                        style={{
                                          display: "inline-block",
                                          padding: "3px 10px",
                                          borderRadius: "4px",
                                          backgroundColor: statusClr.bg,
                                          color: statusClr.color,
                                          fontWeight: 700,
                                          fontSize: "12px",
                                        }}
                                      >
                                        {row.value}
                                      </span>
                                    ) : row.isLink ? (
                                      <a
                                        href={`mailto:${row.value}`}
                                        style={{ color: "#2563eb", textDecoration: "underline" }}
                                      >
                                        {row.value}
                                      </a>
                                    ) : (
                                      row.value
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      ) : (
                        <div
                          dangerouslySetInnerHTML={{ __html: bodyHtml || "" }}
                          style={{
                            fontFamily: "Arial, Helvetica, sans-serif",
                            fontSize: "14px",
                            lineHeight: "1.6",
                            color: "#334155",
                          }}
                        />
                      )}
                    </div>
                  </td>
                </tr>

                {/* Bottom Contact & Revision Footer */}
                <tr>
                  <td
                    style={{
                      backgroundColor: "#ebecee",
                      padding: "20px 36px 16px 36px",
                      borderTop: "1px solid #e2e8f0",
                    }}
                  >
                    <EmailFooterContacts
                      websiteUrl={websiteUrl}
                      phone={phone}
                      address={address}
                      mapsUrl={COMPANY_MAPS_URL}
                      iconWeb={getImg("icon-web.png", "images/social-web.png")}
                      iconPhone={getImg("icon-phone.png", "images/icon-phone.png")}
                      iconPin={getImg("icon-pin.png", "images/icon-pin.png")}
                    />

                    {/* Red Accent Line */}
                    <div style={{ borderBottom: "1.5px solid #A00000", margin: "14px 0 10px 0" }} />

                    {/* Revision & Page Info */}
                    <table role="presentation" width="100%" border={0} cellPadding={0} cellSpacing={0}>
                      <tr>
                        <td
                          align="left"
                          style={{
                            fontFamily: "Arial, Helvetica, sans-serif",
                            fontSize: "13px",
                            fontWeight: 500,
                            color: "#666666",
                          }}
                        >
                          Rev Date : {revDate}
                        </td>
                        <td
                          align="right"
                          style={{
                            fontFamily: "Arial, Helvetica, sans-serif",
                            fontSize: "13px",
                            fontWeight: 500,
                            color: "#666666",
                          }}
                        >
                          Page 1 of 1
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
              <div
                dangerouslySetInnerHTML={{
                  __html: `<!--[if mso]></td></tr></table><![endif]-->`,
                }}
              />
            </td>
          </tr>
        </table>
      </body>
    </html>
  );
};

export function renderSystemNoticeEmailHtml(props: SystemNoticeEmailProps): string {
  const doctype = '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">\n';
  const html = renderToStaticMarkup(<SystemNoticeEmail {...props} />);
  return doctype + html.replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
}
