import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  COMPANY_ADDRESS,
  COMPANY_MAPS_URL,
  COMPANY_PHONE,
  COMPANY_WEBSITE,
} from "../constants/company";
import { EMAIL_FONT, EMAIL_SAFE_HEAD_CSS, EmailFooterContacts } from "./emailSafe";

export interface BusinessOverviewKpi {
  count: number;
  changePercent: string;
  isPositive?: boolean;
}

export interface DailyProfitMetric {
  day: string; // "Monday", "Tuesday", etc.
  salesOrder: number;
  purchaseOrder: number;
  revenue: number;
}

export interface EmployeeAttendanceRow {
  name: string;
  clockIn: string;
  clockOut: string;
  overtime: string;
  leaveStatus: string;
}

export interface WeeklyOverviewEmailProps {
  dateRangeLabel: string;
  revDate: string;
  purchaseOrdersKpi: BusinessOverviewKpi;
  quotationsKpi: BusinessOverviewKpi;
  salesOrdersKpi: BusinessOverviewKpi;
  profitOverview: DailyProfitMetric[];
  attendanceSummary: {
    clockInCount: number;
    clockOutCount: number;
    overtimeCount: number;
    onLeaveCount: number;
  };
  attendanceRows: EmployeeAttendanceRow[];
  imageAssets?: Record<string, string>;
  dashboardUrl?: string;
  websiteUrl?: string;
  phone?: string;
  address?: string;
}

export const WeeklyOverviewEmail: React.FC<WeeklyOverviewEmailProps> = ({
  dateRangeLabel,
  revDate,
  purchaseOrdersKpi = { count: 0, changePercent: "+0.0%", isPositive: true },
  quotationsKpi = { count: 0, changePercent: "+0.0%", isPositive: true },
  salesOrdersKpi = { count: 0, changePercent: "+0.0%", isPositive: true },
  profitOverview = [
    { day: "Monday", salesOrder: 0, purchaseOrder: 0, revenue: 0 },
    { day: "Tuesday", salesOrder: 0, purchaseOrder: 0, revenue: 0 },
    { day: "Wednesday", salesOrder: 0, purchaseOrder: 0, revenue: 0 },
    { day: "Thursday", salesOrder: 0, purchaseOrder: 0, revenue: 0 },
    { day: "Friday", salesOrder: 0, purchaseOrder: 0, revenue: 0 },
    { day: "Saturday", salesOrder: 0, purchaseOrder: 0, revenue: 0 },
    { day: "Sunday", salesOrder: 0, purchaseOrder: 0, revenue: 0 },
  ],
  attendanceSummary = {
    clockInCount: 0,
    clockOutCount: 0,
    overtimeCount: 0,
    onLeaveCount: 0,
  },
  attendanceRows = [],
  imageAssets = {},
  dashboardUrl = "https://strategic.ampracore.com/app/dashboard",
  websiteUrl = COMPANY_WEBSITE,
  phone = COMPANY_PHONE,
  address = COMPANY_ADDRESS,
}) => {
  const getImg = (name: string, fallback: string) => imageAssets[name] || fallback;

  const logoUrl = getImg("si-logo.png", "images/emaillogo.png");
  const calendarIconUrl = getImg("header-calender.png", "images/header-calender.png");
  const heroRightUrl = getImg("hero-right.png", "images/hero-right.png");
  const bottomBannerImgUrl = getImg("hero-right.png", "images/hero-right.png");
  const ampracoreLogoUrl = getImg("ampracorelogo.png", "images/ampracorelogo.png");
  const mailIconUrl = getImg("mail-outline.png", "images/mail-white.png");
  const siWatermarkUrl = getImg("strategic-watermark.png", "images/SI-Watermark.png");
  const dottedWatermarkUrl = getImg("dotted-watermark.png", "images/dotted-watermark.png");

  // PNG Icons for section headers and cards (100% email client compatible)
  const bizIconUrl = getImg("ref-job.png", "images/biz-header.png");
  const profitIconUrl = getImg("row-priority.png", "images/profit-header.png");
  const attendanceIconUrl = getImg("employee-breakdown.png", "images/attendance-header.png");
  const poIconUrl = getImg("ref-po.png", "images/po-icon.png");
  const quoteIconUrl = getImg("ref-cr.png", "images/quote-icon.png");
  const soIconUrl = getImg("ref-so.png", "images/so-icon.png");
  const clockInIconUrl = getImg("TotalEmployees.png", "images/clock-in.png");
  const clockOutIconUrl = getImg("totalovertimehours.png", "images/clock-out.png");
  const overtimeIconUrl = getImg("employeeovertime.png", "images/overtime.png");
  const onLeaveIconUrl = getImg("employeeabsent.png", "images/on-leave.png");
  const poSparklineUrl = getImg("po-sparkline.png", "images/sparkline.png");
  const quoteSparklineUrl = getImg("quote-sparkline.png", "images/sparkline.png");
  const soSparklineUrl = getImg("so-sparkline.png", "images/sparkline.png");

  // Determine max value for chart scaling (default max 100)
  const maxVal = Math.max(
    100,
    ...profitOverview.map((p) => Math.max(p.salesOrder || 0, p.purchaseOrder || 0, p.revenue || 0))
  );

  return (
    <html xmlns="http://www.w3.org/1999/xhtml" {...({ "xmlns:v": "urn:schemas-microsoft-com:vml", "xmlns:o": "urn:schemas-microsoft-com:office:office" } as any)}>
      <head>
        <meta httpEquiv="Content-Type" content="text/html; charset=UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="x-apple-disable-message-reformatting" />
        <title>MRP Weekly Overview Report</title>
        <style
          dangerouslySetInnerHTML={{
            __html: EMAIL_SAFE_HEAD_CSS,
          }}
        />
      </head>
      <body style={{ margin: 0, padding: 0, backgroundColor: "#f4f5f8", width: "100%" }}>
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
          MRP Weekly Overview Report — Summary of business performance, employee attendance, and operational metrics.
          &nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;
        </div>

        {/* Outer Background Wrapper */}
        <table
          role="presentation"
          width="100%"
          border={0}
          cellPadding={0}
          cellSpacing={0}
          style={{ backgroundColor: "#f4f5f8", margin: 0, padding: "20px 0" }}
        >
          <tr>
            <td align="center" style={{ padding: "0 8px" }}>
              {/* Main Card Container (Fixed 680px standard email max width) */}
              <table
                role="presentation"
                className="email-container"
                width={680}
                border={0}
                cellPadding={0}
                cellSpacing={0}
                style={{
                  width: "680px",
                  maxWidth: "680px",
                  backgroundColor: "#ffffff",
                  border: "1px solid #e2e8f0",
                  backgroundImage: `url('${siWatermarkUrl}'), url('${dottedWatermarkUrl}'), url('${dottedWatermarkUrl}')`,
                  backgroundRepeat: "no-repeat, no-repeat, no-repeat",
                  backgroundPosition: "right 0px top 140px, left 15px bottom 180px, right 15px bottom 40px",
                  backgroundSize: "280px auto, 240px auto, 240px auto",
                }}
              >
                {/* Microsoft Outlook Desktop VML Watermarks Fallback */}
                <tr>
                  <td style={{ padding: 0, fontSize: 0, lineHeight: 0 }}>
                    <div
                      dangerouslySetInnerHTML={{
                        __html: `<!--[if gte mso 9]>
                        <v:image src="${siWatermarkUrl}" style="position:absolute;width:280px;height:280px;top:140px;right:0px;z-index:-1;" />
                        <v:image src="${dottedWatermarkUrl}" style="position:absolute;width:240px;height:240px;bottom:180px;left:15px;z-index:-1;" />
                        <v:image src="${dottedWatermarkUrl}" style="position:absolute;width:240px;height:240px;bottom:40px;right:15px;z-index:-1;" />
                        <![endif]-->`,
                      }}
                    />
                  </td>
                </tr>
                {/* -------------------- HEADER -------------------- */}
                <tr>
                  <td style={{ padding: "20px 32px 14px 32px" }}>
                    <table role="presentation" width="100%" border={0} cellPadding={0} cellSpacing={0}>
                      <tr>
                        {/* Logo Left */}
                        <td align="left" valign="middle">
                          <a
                            href={dashboardUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ textDecoration: "none", display: "inline-block" }}
                          >
                            <img
                              src={logoUrl}
                              alt="Strategic Innovations"
                              height="40"
                              style={{ height: "40px", width: "auto", display: "block", border: 0 }}
                            />
                          </a>
                        </td>
                        {/* Title & Date Right */}
                        <td align="right" valign="middle">
                          <table role="presentation" border={0} cellPadding={0} cellSpacing={0} align="right">
                            <tr>
                              <td valign="middle" style={{ paddingRight: "8px" }}>
                                <img
                                  src={calendarIconUrl}
                                  alt=""
                                  width="20"
                                  height="20"
                                  style={{ width: "20px", height: "20px", display: "block", border: 0 }}
                                />
                              </td>
                              <td valign="middle" align="left">
                                <div
                                  style={{
                                    fontFamily: EMAIL_FONT,
                                    fontSize: "15px",
                                    fontWeight: 700,
                                    color: "#111827",
                                    lineHeight: "1.2",
                                  }}
                                >
                                  Weekly Report
                                </div>
                                <div
                                  style={{
                                    fontFamily: EMAIL_FONT,
                                    fontSize: "12px",
                                    fontWeight: 500,
                                    color: "#4B5563",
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
                  </td>
                </tr>

                {/* Red Header Divider Line */}
                <tr>
                  <td style={{ padding: "0 32px" }}>
                    <table role="presentation" width="100%" border={0} cellPadding={0} cellSpacing={0}>
                      <tr>
                        <td
                          height={2}
                          {...({ bgcolor: "#b91c1c" } as any)}
                          style={{
                            fontSize: 0,
                            lineHeight: 0,
                            height: "2px",
                            backgroundColor: "#b91c1c",
                          }}
                        >
                          &nbsp;
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                {/* -------------------- HERO SECTION -------------------- */}
                <tr>
                  <td style={{ padding: "24px 32px 20px 32px" }}>
                    <table role="presentation" width="100%" border={0} cellPadding={0} cellSpacing={0}>
                      <tr>
                        {/* Text Column */}
                        <td width="55%" valign="middle" style={{ paddingRight: "16px" }}>
                          <h1
                            style={{
                              margin: "0 0 2px 0",
                              fontFamily: EMAIL_FONT,
                              fontSize: "26px",
                              fontWeight: 800,
                              color: "#111827",
                              lineHeight: "1.2",
                            }}
                          >
                            MRP Weekly
                          </h1>
                          <h1
                            style={{
                              margin: "0 0 10px 0",
                              fontFamily: EMAIL_FONT,
                              fontSize: "26px",
                              fontWeight: 800,
                              color: "#b91c1c",
                              lineHeight: "1.2",
                            }}
                          >
                            Overview Report
                          </h1>
                          <p
                            style={{
                              margin: "0 0 18px 0",
                              fontFamily: EMAIL_FONT,
                              fontSize: "13px",
                              color: "#6B7280",
                              lineHeight: "1.45",
                            }}
                          >
                            Here&rsquo;s your weekly overview of business performance, employee attendance and key operational statistic
                          </p>

                          {/* CTA Button */}
                          <table role="presentation" border={0} cellPadding={0} cellSpacing={0}>
                            <tr>
                              <td
                                align="center"
                                {...({ bgcolor: "#b91c1c" } as any)}
                                style={{
                                  backgroundColor: "#b91c1c",
                                  borderRadius: "6px",
                                  padding: "9px 20px",
                                }}
                              >
                                <a
                                  href={dashboardUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{
                                    fontFamily: EMAIL_FONT,
                                    fontSize: "13px",
                                    fontWeight: 700,
                                    color: "#FFFFFF",
                                    textDecoration: "none",
                                    display: "inline-block",
                                  }}
                                >
                                  View full dashboard
                                </a>
                              </td>
                            </tr>
                          </table>
                        </td>

                        {/* Image Column — hero right */}
                        <td width="45%" valign="middle" align="right">
                          <img
                            src={heroRightUrl}
                            alt="MRP Overview"
                            width="250"
                            style={{
                              width: "100%",
                              maxWidth: "250px",
                              height: "auto",
                              display: "block",
                              border: 0,
                            }}
                          />
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                {/* -------------------- BUSINESS OVERVIEW SECTION -------------------- */}
                <tr>
                  <td style={{ padding: "12px 32px 24px 32px" }}>
                    {/* Section Header */}
                    <table role="presentation" width="100%" border={0} cellPadding={0} cellSpacing={0} style={{ marginBottom: "14px" }}>
                      <tr>
                        <td valign="middle" width="22" style={{ paddingRight: "8px" }}>
                          <img
                            src={bizIconUrl}
                            alt=""
                            width="20"
                            height="20"
                            style={{ width: "20px", height: "20px", display: "block", border: 0 }}
                          />
                        </td>
                        <td
                          valign="middle"
                          style={{
                            fontFamily: EMAIL_FONT,
                            fontSize: "16px",
                            fontWeight: 700,
                            color: "#111827",
                          }}
                        >
                          Business Overview
                        </td>
                      </tr>
                    </table>

                    {/* 3 Equal Width KPI Cards */}
                    <table role="presentation" width="100%" border={0} cellPadding={0} cellSpacing={0}>
                      <tr>
                        {/* Purchase Orders Card */}
                        <td width="31.3%" valign="top">
                          <table
                            role="presentation"
                            width="100%"
                            border={0}
                            cellPadding={0}
                            cellSpacing={0}
                            style={{
                              border: "1px solid #E5E7EB",
                              borderRadius: "10px",
                              backgroundColor: "#FFFFFF",
                              padding: "14px 12px",
                            }}
                          >
                            <tr>
                              <td valign="top">
                                <table role="presentation" width="100%" border={0} cellPadding={0} cellSpacing={0}>
                                  <tr>
                                    <td valign="top" style={{ paddingRight: "4px" }}>
                                      <table role="presentation" border={0} cellPadding={0} cellSpacing={0} style={{ marginBottom: "10px" }}>
                                        <tr>
                                          <td
                                            width="28"
                                            height="28"
                                            align="center"
                                            valign="middle"
                                            {...({ bgcolor: "#FEE2E2" } as any)}
                                            style={{
                                              backgroundColor: "#FEE2E2",
                                              borderRadius: "50%",
                                            }}
                                          >
                                            <img
                                              src={poIconUrl}
                                              alt=""
                                              width="15"
                                              height="15"
                                              style={{ width: "15px", height: "15px", display: "block", margin: "auto", border: 0 }}
                                            />
                                          </td>
                                          <td
                                            valign="middle"
                                            style={{
                                              paddingLeft: "6px",
                                              fontFamily: EMAIL_FONT,
                                              fontSize: "12px",
                                              fontWeight: 600,
                                              color: "#374151",
                                            }}
                                          >
                                            Purchase Orders
                                          </td>
                                        </tr>
                                      </table>

                                      <div style={{ fontFamily: EMAIL_FONT, fontSize: "22px", fontWeight: 800, color: "#111827" }}>
                                        {purchaseOrdersKpi.count}
                                      </div>
                                      <div style={{ fontFamily: EMAIL_FONT, fontSize: "11px", color: "#9CA3AF", marginTop: "2px" }}>
                                        This week
                                      </div>
                                      <div style={{ marginTop: "6px" }}>
                                        <span
                                          style={{
                                            fontFamily: EMAIL_FONT,
                                            fontSize: "10px",
                                            fontWeight: 700,
                                            color: purchaseOrdersKpi.isPositive !== false ? "#059669" : "#DC2626",
                                            backgroundColor: purchaseOrdersKpi.isPositive !== false ? "#D1FAE5" : "#FEE2E2",
                                            padding: "3px 8px",
                                            borderRadius: "10px",
                                            display: "inline-block",
                                            lineHeight: "1",
                                            whiteSpace: "nowrap",
                                          }}
                                        >
                                          {purchaseOrdersKpi.isPositive !== false ? "↗ " : "↘ "}{purchaseOrdersKpi.changePercent}
                                        </span>
                                      </div>
                                    </td>
                                    {/* Sparkline Image */}
                                    <td align="right" valign="bottom" style={{ width: "55px" }}>
                                      <img
                                        src={poSparklineUrl}
                                        alt=""
                                        width="55"
                                        height="32"
                                        style={{ width: "55px", height: "32px", display: "block", border: 0 }}
                                      />
                                    </td>
                                  </tr>
                                </table>
                              </td>
                            </tr>
                          </table>
                        </td>

                        <td width="3%">&nbsp;</td>

                        {/* Quotations Card */}
                        <td width="31.3%" valign="top">
                          <table
                            role="presentation"
                            width="100%"
                            border={0}
                            cellPadding={0}
                            cellSpacing={0}
                            style={{
                              border: "1px solid #E5E7EB",
                              borderRadius: "10px",
                              backgroundColor: "#FFFFFF",
                              padding: "14px 12px",
                            }}
                          >
                            <tr>
                              <td valign="top">
                                <table role="presentation" width="100%" border={0} cellPadding={0} cellSpacing={0}>
                                  <tr>
                                    <td valign="top" style={{ paddingRight: "4px" }}>
                                      <table role="presentation" border={0} cellPadding={0} cellSpacing={0} style={{ marginBottom: "10px" }}>
                                        <tr>
                                          <td
                                            width="28"
                                            height="28"
                                            align="center"
                                            valign="middle"
                                            {...({ bgcolor: "#FEE2E2" } as any)}
                                            style={{
                                              backgroundColor: "#FEE2E2",
                                              borderRadius: "50%",
                                            }}
                                          >
                                            <img
                                              src={quoteIconUrl}
                                              alt=""
                                              width="15"
                                              height="15"
                                              style={{ width: "15px", height: "15px", display: "block", margin: "auto", border: 0 }}
                                            />
                                          </td>
                                          <td
                                            valign="middle"
                                            style={{
                                              paddingLeft: "6px",
                                              fontFamily: EMAIL_FONT,
                                              fontSize: "12px",
                                              fontWeight: 600,
                                              color: "#374151",
                                            }}
                                          >
                                            Quotations
                                          </td>
                                        </tr>
                                      </table>

                                      <div style={{ fontFamily: EMAIL_FONT, fontSize: "22px", fontWeight: 800, color: "#111827" }}>
                                        {quotationsKpi.count}
                                      </div>
                                      <div style={{ fontFamily: EMAIL_FONT, fontSize: "11px", color: "#9CA3AF", marginTop: "2px" }}>
                                        This week
                                      </div>
                                      <div style={{ marginTop: "6px" }}>
                                        <span
                                          style={{
                                            fontFamily: EMAIL_FONT,
                                            fontSize: "10px",
                                            fontWeight: 700,
                                            color: quotationsKpi.isPositive !== false ? "#059669" : "#DC2626",
                                            backgroundColor: quotationsKpi.isPositive !== false ? "#D1FAE5" : "#FEE2E2",
                                            padding: "3px 8px",
                                            borderRadius: "10px",
                                            display: "inline-block",
                                            lineHeight: "1",
                                            whiteSpace: "nowrap",
                                          }}
                                        >
                                          {quotationsKpi.isPositive !== false ? "↗ " : "↘ "}{quotationsKpi.changePercent}
                                        </span>
                                      </div>
                                    </td>
                                    {/* Sparkline Image */}
                                    <td align="right" valign="bottom" style={{ width: "55px" }}>
                                      <img
                                        src={quoteSparklineUrl}
                                        alt=""
                                        width="55"
                                        height="32"
                                        style={{ width: "55px", height: "32px", display: "block", border: 0 }}
                                      />
                                    </td>
                                  </tr>
                                </table>
                              </td>
                            </tr>
                          </table>
                        </td>

                        <td width="3%">&nbsp;</td>

                        {/* Sales Orders Card */}
                        <td width="31.3%" valign="top">
                          <table
                            role="presentation"
                            width="100%"
                            border={0}
                            cellPadding={0}
                            cellSpacing={0}
                            style={{
                              border: "1px solid #E5E7EB",
                              borderRadius: "10px",
                              backgroundColor: "#FFFFFF",
                              padding: "14px 12px",
                            }}
                          >
                            <tr>
                              <td valign="top">
                                <table role="presentation" width="100%" border={0} cellPadding={0} cellSpacing={0}>
                                  <tr>
                                    <td valign="top" style={{ paddingRight: "4px" }}>
                                      <table role="presentation" border={0} cellPadding={0} cellSpacing={0} style={{ marginBottom: "10px" }}>
                                        <tr>
                                          <td
                                            width="28"
                                            height="28"
                                            align="center"
                                            valign="middle"
                                            {...({ bgcolor: "#FEE2E2" } as any)}
                                            style={{
                                              backgroundColor: "#FEE2E2",
                                              borderRadius: "50%",
                                            }}
                                          >
                                            <img
                                              src={soIconUrl}
                                              alt=""
                                              width="15"
                                              height="15"
                                              style={{ width: "15px", height: "15px", display: "block", margin: "auto", border: 0 }}
                                            />
                                          </td>
                                          <td
                                            valign="middle"
                                            style={{
                                              paddingLeft: "6px",
                                              fontFamily: EMAIL_FONT,
                                              fontSize: "12px",
                                              fontWeight: 600,
                                              color: "#374151",
                                            }}
                                          >
                                            Sales Orders
                                          </td>
                                        </tr>
                                      </table>

                                      <div style={{ fontFamily: EMAIL_FONT, fontSize: "22px", fontWeight: 800, color: "#111827" }}>
                                        {salesOrdersKpi.count}
                                      </div>
                                      <div style={{ fontFamily: EMAIL_FONT, fontSize: "11px", color: "#9CA3AF", marginTop: "2px" }}>
                                        This week
                                      </div>
                                      <div style={{ marginTop: "6px" }}>
                                        <span
                                          style={{
                                            fontFamily: EMAIL_FONT,
                                            fontSize: "10px",
                                            fontWeight: 700,
                                            color: salesOrdersKpi.isPositive !== false ? "#059669" : "#DC2626",
                                            backgroundColor: salesOrdersKpi.isPositive !== false ? "#D1FAE5" : "#FEE2E2",
                                            padding: "3px 8px",
                                            borderRadius: "10px",
                                            display: "inline-block",
                                            lineHeight: "1",
                                            whiteSpace: "nowrap",
                                          }}
                                        >
                                          {salesOrdersKpi.isPositive !== false ? "↗ " : "↘ "}{salesOrdersKpi.changePercent}
                                        </span>
                                      </div>
                                    </td>
                                    {/* Sparkline Image */}
                                    <td align="right" valign="bottom" style={{ width: "55px" }}>
                                      <img
                                        src={soSparklineUrl}
                                        alt=""
                                        width="55"
                                        height="32"
                                        style={{ width: "55px", height: "32px", display: "block", border: 0 }}
                                      />
                                    </td>
                                  </tr>
                                </table>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                {/* -------------------- PROFIT OVERVIEW SECTION -------------------- */}
                <tr>
                  <td style={{ padding: "16px 32px 28px 32px" }}>
                    {/* Header + Legend */}
                    <table role="presentation" width="100%" border={0} cellPadding={0} cellSpacing={0} style={{ marginBottom: "16px" }}>
                      <tr>
                        {/* Title Left */}
                        <td valign="middle" align="left">
                          <table role="presentation" border={0} cellPadding={0} cellSpacing={0}>
                            <tr>
                              <td valign="middle" style={{ paddingRight: "8px" }}>
                                <img
                                  src={profitIconUrl}
                                  alt=""
                                  width="20"
                                  height="20"
                                  style={{ width: "20px", height: "20px", display: "block", border: 0 }}
                                />
                              </td>
                              <td
                                valign="middle"
                                style={{
                                  fontFamily: EMAIL_FONT,
                                  fontSize: "16px",
                                  fontWeight: 700,
                                  color: "#111827",
                                }}
                              >
                                Profit Overview
                              </td>
                            </tr>
                          </table>
                        </td>

                        {/* Legend Right */}
                        <td valign="middle" align="right">
                          <table role="presentation" border={0} cellPadding={0} cellSpacing={0} align="right">
                            <tr>
                              <td valign="middle" style={{ paddingRight: "14px" }}>
                                <span style={{ display: "inline-block", width: "14px", height: "5px", backgroundColor: "#800000", borderRadius: "2px", marginRight: "5px", verticalAlign: "middle" }}></span>
                                <span style={{ fontFamily: EMAIL_FONT, fontSize: "11px", color: "#374151", fontWeight: 600 }}>Sales Order</span>
                              </td>
                              <td valign="middle" style={{ paddingRight: "14px" }}>
                                <span style={{ display: "inline-block", width: "14px", height: "5px", backgroundColor: "#1F1B52", borderRadius: "2px", marginRight: "5px", verticalAlign: "middle" }}></span>
                                <span style={{ fontFamily: EMAIL_FONT, fontSize: "11px", color: "#374151", fontWeight: 600 }}>Purchase Order</span>
                              </td>
                              <td valign="middle">
                                <span style={{ display: "inline-block", width: "14px", height: "5px", backgroundColor: "#D48806", borderRadius: "2px", marginRight: "5px", verticalAlign: "middle" }}></span>
                                <span style={{ fontFamily: EMAIL_FONT, fontSize: "11px", color: "#374151", fontWeight: 600 }}>Revenue</span>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    {/* Chart Container */}
                    <table role="presentation" width="100%" border={0} cellPadding={0} cellSpacing={0}>
                      <tr>
                        {/* Y-Axis Labels Column */}
                        <td width="36" valign="top" style={{ paddingRight: "8px" }}>
                          <table role="presentation" width="100%" border={0} cellPadding={0} cellSpacing={0} style={{ height: "140px" }}>
                            {["$100", "$80", "$60", "$40", "$20", "0"].map((lbl, i) => (
                              <tr key={i}>
                                <td
                                  align="right"
                                  valign="middle"
                                  style={{
                                    fontFamily: EMAIL_FONT,
                                    fontSize: "10px",
                                    color: "#9CA3AF",
                                    height: "23px",
                                  }}
                                >
                                  {lbl}
                                </td>
                              </tr>
                            ))}
                          </table>
                        </td>

                        {/* Chart Area Column */}
                        <td valign="top">
                          <table role="presentation" width="100%" border={0} cellPadding={0} cellSpacing={0}>
                            {/* Gridlines & Bar Container Area */}
                            <tr>
                              <td style={{ borderBottom: "1px dashed #E5E7EB", paddingBottom: "4px" }}>
                                <table role="presentation" width="100%" border={0} cellPadding={0} cellSpacing={0} style={{ height: "135px" }}>
                                  <tr>
                                    {profitOverview.map((item, idx) => {
                                      // Scale bar heights relative to 120px max chart height
                                      const maxHeightPx = 120;
                                      const soHeight = Math.max(6, Math.round(((item.salesOrder || 0) / maxVal) * maxHeightPx));
                                      const poHeight = Math.max(6, Math.round(((item.purchaseOrder || 0) / maxVal) * maxHeightPx));
                                      const revHeight = Math.max(6, Math.round(((item.revenue || 0) / maxVal) * maxHeightPx));

                                      return (
                                        <td key={idx} width="14%" align="center" valign="bottom" style={{ borderLeft: idx > 0 ? "1px dashed #F3F4F6" : "none", padding: "0 2px" }}>
                                          {/* 3 Vertical Bars side-by-side */}
                                          <table role="presentation" border={0} cellPadding={0} cellSpacing={0} align="center">
                                            <tr>
                                              {/* Sales Order Bar */}
                                              <td valign="bottom" style={{ padding: "0 1px" }}>
                                                <table role="presentation" border={0} cellPadding={0} cellSpacing={0}>
                                                  <tr>
                                                    <td
                                                      width={10}
                                                      height={soHeight}
                                                      {...({ bgcolor: "#800000" } as any)}
                                                      style={{
                                                        backgroundColor: "#800000",
                                                        width: "10px",
                                                        height: `${soHeight}px`,
                                                        fontSize: 0,
                                                        lineHeight: 0,
                                                        borderRadius: "2px 2px 0 0",
                                                      }}
                                                    >
                                                      &nbsp;
                                                    </td>
                                                  </tr>
                                                </table>
                                              </td>

                                              {/* Purchase Order Bar */}
                                              <td valign="bottom" style={{ padding: "0 1px" }}>
                                                <table role="presentation" border={0} cellPadding={0} cellSpacing={0}>
                                                  <tr>
                                                    <td
                                                      width={10}
                                                      height={poHeight}
                                                      {...({ bgcolor: "#1F1B52" } as any)}
                                                      style={{
                                                        backgroundColor: "#1F1B52",
                                                        width: "10px",
                                                        height: `${poHeight}px`,
                                                        fontSize: 0,
                                                        lineHeight: 0,
                                                        borderRadius: "2px 2px 0 0",
                                                      }}
                                                    >
                                                      &nbsp;
                                                    </td>
                                                  </tr>
                                                </table>
                                              </td>

                                              {/* Revenue Bar */}
                                              <td valign="bottom" style={{ padding: "0 1px" }}>
                                                <table role="presentation" border={0} cellPadding={0} cellSpacing={0}>
                                                  <tr>
                                                    <td
                                                      width={10}
                                                      height={revHeight}
                                                      {...({ bgcolor: "#D48806" } as any)}
                                                      style={{
                                                        backgroundColor: "#D48806",
                                                        width: "10px",
                                                        height: `${revHeight}px`,
                                                        fontSize: 0,
                                                        lineHeight: 0,
                                                        borderRadius: "2px 2px 0 0",
                                                      }}
                                                    >
                                                      &nbsp;
                                                    </td>
                                                  </tr>
                                                </table>
                                              </td>
                                            </tr>
                                          </table>
                                        </td>
                                      );
                                    })}
                                  </tr>
                                </table>
                              </td>
                            </tr>

                            {/* X-Axis Days Labels */}
                            <tr>
                              <td style={{ paddingTop: "8px" }}>
                                <table role="presentation" width="100%" border={0} cellPadding={0} cellSpacing={0}>
                                  <tr>
                                    {profitOverview.map((item, idx) => (
                                      <td key={idx} width="14%" align="center">
                                        <span
                                          style={{
                                            fontFamily: EMAIL_FONT,
                                            fontSize: "11px",
                                            fontWeight: 500,
                                            color: "#4B5563",
                                          }}
                                        >
                                          {item.day}
                                        </span>
                                      </td>
                                    ))}
                                  </tr>
                                </table>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                {/* -------------------- EMPLOYEE ATTENDANCE SUMMARY SECTION -------------------- */}
                <tr>
                  <td style={{ padding: "16px 32px 28px 32px" }}>
                    {/* Section Header */}
                    <table role="presentation" width="100%" border={0} cellPadding={0} cellSpacing={0} style={{ marginBottom: "14px" }}>
                      <tr>
                        <td valign="middle" width="22" style={{ paddingRight: "8px" }}>
                          <img
                            src={attendanceIconUrl}
                            alt=""
                            width="20"
                            height="20"
                            style={{ width: "20px", height: "20px", display: "block", border: 0 }}
                          />
                        </td>
                        <td
                          valign="middle"
                          style={{
                            fontFamily: EMAIL_FONT,
                            fontSize: "16px",
                            fontWeight: 700,
                            color: "#111827",
                          }}
                        >
                          Employee Attendance Summary
                        </td>
                      </tr>
                    </table>

                    {/* 4 Equal-Width Summary Cards */}
                    <table role="presentation" width="100%" border={0} cellPadding={0} cellSpacing={0} style={{ marginBottom: "20px" }}>
                      <tr>
                        {/* Clock In Card */}
                        <td width="23.5%" valign="top">
                          <table
                            role="presentation"
                            width="100%"
                            border={0}
                            cellPadding={0}
                            cellSpacing={0}
                            style={{
                              border: "1px solid #E5E7EB",
                              borderRadius: "10px",
                              backgroundColor: "#FFFFFF",
                              borderBottom: "3.5px solid #10B981",
                              padding: "12px 10px",
                            }}
                          >
                            <tr>
                              <td>
                                <table role="presentation" border={0} cellPadding={0} cellSpacing={0}>
                                  <tr>
                                    <td
                                      width="26"
                                      height="26"
                                      align="center"
                                      valign="middle"
                                      {...({ bgcolor: "#DCFCE7" } as any)}
                                      style={{ backgroundColor: "#DCFCE7", borderRadius: "50%" }}
                                    >
                                      <img
                                        src={clockInIconUrl}
                                        alt=""
                                        width="15"
                                        height="15"
                                        style={{ width: "15px", height: "15px", display: "block", margin: "auto", border: 0 }}
                                      />
                                    </td>
                                    <td style={{ paddingLeft: "6px", fontFamily: EMAIL_FONT, fontSize: "11px", fontWeight: 600, color: "#374151" }}>
                                      Clock In
                                    </td>
                                  </tr>
                                </table>
                                <div style={{ fontFamily: EMAIL_FONT, fontSize: "18px", fontWeight: 800, color: "#111827", marginTop: "6px" }}>
                                  {attendanceSummary.clockInCount}
                                </div>
                                <div style={{ fontFamily: EMAIL_FONT, fontSize: "10px", color: "#9CA3AF" }}>
                                  Employees
                                </div>
                              </td>
                            </tr>
                          </table>
                        </td>

                        <td width="2%">&nbsp;</td>

                        {/* Clock Out Card */}
                        <td width="23.5%" valign="top">
                          <table
                            role="presentation"
                            width="100%"
                            border={0}
                            cellPadding={0}
                            cellSpacing={0}
                            style={{
                              border: "1px solid #E5E7EB",
                              borderRadius: "10px",
                              backgroundColor: "#FFFFFF",
                              borderBottom: "3.5px solid #EF4444",
                              padding: "12px 10px",
                            }}
                          >
                            <tr>
                              <td>
                                <table role="presentation" border={0} cellPadding={0} cellSpacing={0}>
                                  <tr>
                                    <td
                                      width="26"
                                      height="26"
                                      align="center"
                                      valign="middle"
                                      {...({ bgcolor: "#FEE2E2" } as any)}
                                      style={{ backgroundColor: "#FEE2E2", borderRadius: "50%" }}
                                    >
                                      <img
                                        src={clockOutIconUrl}
                                        alt=""
                                        width="15"
                                        height="15"
                                        style={{ width: "15px", height: "15px", display: "block", margin: "auto", border: 0 }}
                                      />
                                    </td>
                                    <td style={{ paddingLeft: "6px", fontFamily: EMAIL_FONT, fontSize: "11px", fontWeight: 600, color: "#374151" }}>
                                      Clock Out
                                    </td>
                                  </tr>
                                </table>
                                <div style={{ fontFamily: EMAIL_FONT, fontSize: "18px", fontWeight: 800, color: "#111827", marginTop: "6px" }}>
                                  {attendanceSummary.clockOutCount}
                                </div>
                                <div style={{ fontFamily: EMAIL_FONT, fontSize: "10px", color: "#9CA3AF" }}>
                                  Employees
                                </div>
                              </td>
                            </tr>
                          </table>
                        </td>

                        <td width="2%">&nbsp;</td>

                        {/* Overtime Card */}
                        <td width="23.5%" valign="top">
                          <table
                            role="presentation"
                            width="100%"
                            border={0}
                            cellPadding={0}
                            cellSpacing={0}
                            style={{
                              border: "1px solid #E5E7EB",
                              borderRadius: "10px",
                              backgroundColor: "#FFFFFF",
                              borderBottom: "3.5px solid #F59E0B",
                              padding: "12px 10px",
                            }}
                          >
                            <tr>
                              <td>
                                <table role="presentation" border={0} cellPadding={0} cellSpacing={0}>
                                  <tr>
                                    <td
                                      width="26"
                                      height="26"
                                      align="center"
                                      valign="middle"
                                      {...({ bgcolor: "#FEF3C7" } as any)}
                                      style={{ backgroundColor: "#FEF3C7", borderRadius: "50%" }}
                                    >
                                      <img
                                        src={overtimeIconUrl}
                                        alt=""
                                        width="15"
                                        height="15"
                                        style={{ width: "15px", height: "15px", display: "block", margin: "auto", border: 0 }}
                                      />
                                    </td>
                                    <td style={{ paddingLeft: "6px", fontFamily: EMAIL_FONT, fontSize: "11px", fontWeight: 600, color: "#374151" }}>
                                      Overtime
                                    </td>
                                  </tr>
                                </table>
                                <div style={{ fontFamily: EMAIL_FONT, fontSize: "18px", fontWeight: 800, color: "#111827", marginTop: "6px" }}>
                                  {attendanceSummary.overtimeCount}
                                </div>
                                <div style={{ fontFamily: EMAIL_FONT, fontSize: "10px", color: "#9CA3AF" }}>
                                  Employees
                                </div>
                              </td>
                            </tr>
                          </table>
                        </td>

                        <td width="2%">&nbsp;</td>

                        {/* On Leave Card */}
                        <td width="23.5%" valign="top">
                          <table
                            role="presentation"
                            width="100%"
                            border={0}
                            cellPadding={0}
                            cellSpacing={0}
                            style={{
                              border: "1px solid #E5E7EB",
                              borderRadius: "10px",
                              backgroundColor: "#FFFFFF",
                              borderBottom: "3.5px solid #3B82F6",
                              padding: "12px 10px",
                            }}
                          >
                            <tr>
                              <td>
                                <table role="presentation" border={0} cellPadding={0} cellSpacing={0}>
                                  <tr>
                                    <td
                                      width="26"
                                      height="26"
                                      align="center"
                                      valign="middle"
                                      {...({ bgcolor: "#DBEAFE" } as any)}
                                      style={{ backgroundColor: "#DBEAFE", borderRadius: "50%" }}
                                    >
                                      <img
                                        src={onLeaveIconUrl}
                                        alt=""
                                        width="15"
                                        height="15"
                                        style={{ width: "15px", height: "15px", display: "block", margin: "auto", border: 0 }}
                                      />
                                    </td>
                                    <td style={{ paddingLeft: "6px", fontFamily: EMAIL_FONT, fontSize: "11px", fontWeight: 600, color: "#374151" }}>
                                      On Leave
                                    </td>
                                  </tr>
                                </table>
                                <div style={{ fontFamily: EMAIL_FONT, fontSize: "18px", fontWeight: 800, color: "#111827", marginTop: "6px" }}>
                                  {attendanceSummary.onLeaveCount}
                                </div>
                                <div style={{ fontFamily: EMAIL_FONT, fontSize: "10px", color: "#9CA3AF" }}>
                                  Employees
                                </div>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    {/* Employee Attendance Table */}
                    <table
                      role="presentation"
                      width="100%"
                      border={0}
                      cellPadding={0}
                      cellSpacing={0}
                      style={{
                        border: "1px solid #E5E7EB",
                        borderRadius: "12px",
                        overflow: "hidden",
                        backgroundColor: "#FFFFFF",
                      }}
                    >
                      {/* Table Header */}
                      <tr {...({ bgcolor: "#000000" } as any)} style={{ backgroundColor: "#000000" }}>
                        <td
                          width="24%"
                          style={{
                            padding: "11px 14px",
                            fontFamily: EMAIL_FONT,
                            fontSize: "12px",
                            fontWeight: 700,
                            color: "#FFFFFF",
                          }}
                        >
                          Name
                        </td>
                        <td
                          width="19%"
                          align="center"
                          style={{
                            padding: "11px 14px",
                            fontFamily: EMAIL_FONT,
                            fontSize: "12px",
                            fontWeight: 700,
                            color: "#FFFFFF",
                          }}
                        >
                          Clock In
                        </td>
                        <td
                          width="19%"
                          align="center"
                          style={{
                            padding: "11px 14px",
                            fontFamily: EMAIL_FONT,
                            fontSize: "12px",
                            fontWeight: 700,
                            color: "#FFFFFF",
                          }}
                        >
                          Clock Out
                        </td>
                        <td
                          width="19%"
                          align="center"
                          style={{
                            padding: "11px 14px",
                            fontFamily: EMAIL_FONT,
                            fontSize: "12px",
                            fontWeight: 700,
                            color: "#FFFFFF",
                          }}
                        >
                          Over-Time
                        </td>
                        <td
                          width="19%"
                          align="center"
                          style={{
                            padding: "11px 14px",
                            fontFamily: EMAIL_FONT,
                            fontSize: "12px",
                            fontWeight: 700,
                            color: "#FFFFFF",
                          }}
                        >
                          Leave Status
                        </td>
                      </tr>

                      {/* Table Rows */}
                      {attendanceRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            align="center"
                            style={{
                              padding: "16px",
                              fontFamily: EMAIL_FONT,
                              fontSize: "12px",
                              color: "#6B7280",
                            }}
                          >
                            No attendance records for this period.
                          </td>
                        </tr>
                      ) : (
                        attendanceRows.map((row, idx) => (
                          <tr
                            key={idx}
                            style={{
                              borderTop: "1px solid #E5E7EB",
                              backgroundColor: idx % 2 === 1 ? "#FAFAFA" : "#FFFFFF",
                            }}
                          >
                            <td
                              style={{
                                padding: "10px 14px",
                                fontFamily: EMAIL_FONT,
                                fontSize: "12px",
                                color: "#111827",
                                fontWeight: 500,
                              }}
                            >
                              {row.name}
                            </td>
                            <td
                              align="center"
                              style={{
                                padding: "10px 14px",
                                fontFamily: EMAIL_FONT,
                                fontSize: "12px",
                                color: "#374151",
                              }}
                            >
                              {row.clockIn || "—"}
                            </td>
                            <td
                              align="center"
                              style={{
                                padding: "10px 14px",
                                fontFamily: EMAIL_FONT,
                                fontSize: "12px",
                                color: "#374151",
                              }}
                            >
                              {row.clockOut || "—"}
                            </td>
                            <td
                              align="center"
                              style={{
                                padding: "10px 14px",
                                fontFamily: EMAIL_FONT,
                                fontSize: "12px",
                                fontWeight: row.overtime && row.overtime !== "—" ? 700 : 400,
                                color: row.overtime && row.overtime !== "—" ? "#b91c1c" : "#6B7280",
                              }}
                            >
                              {row.overtime || "—"}
                            </td>
                            <td
                              align="center"
                              style={{
                                padding: "10px 14px",
                                fontFamily: EMAIL_FONT,
                                fontSize: "12px",
                                color: row.leaveStatus && row.leaveStatus !== "—" ? "#b91c1c" : "#6B7280",
                              }}
                            >
                              {row.leaveStatus || "—"}
                            </td>
                          </tr>
                        ))
                      )}
                    </table>
                  </td>
                </tr>

                {/* -------------------- DASHBOARD BANNER CARD -------------------- */}
                <tr>
                  <td style={{ padding: "0 32px 24px 32px" }}>
                    <table
                      role="presentation"
                      width="100%"
                      border={0}
                      cellPadding={0}
                      cellSpacing={0}
                      {...({ bgcolor: "#6b0000" } as any)}
                      style={{
                        backgroundColor: "#6b0000",
                        borderRadius: "12px",
                        overflow: "hidden",
                      }}
                    >
                      <tr>
                        {/* Mockup Devices Image Left */}
                        <td width="32%" valign="middle" style={{ padding: "10px 0 10px 14px" }}>
                          <img
                            src={bottomBannerImgUrl}
                            alt="MRP Dashboard Mockup"
                            width="145"
                            style={{
                              width: "100%",
                              maxWidth: "145px",
                              height: "auto",
                              display: "block",
                              border: 0,
                            }}
                          />
                        </td>

                        {/* Copy & CTA Right */}
                        <td width="68%" valign="middle" style={{ padding: "12px 18px 12px 10px" }}>
                          <p
                            style={{
                              margin: "0 0 10px 0",
                              fontFamily: EMAIL_FONT,
                              fontSize: "12.5px",
                              color: "#FFFFFF",
                              lineHeight: "1.4",
                            }}
                          >
                            For more detailed insights and advanced analytics, visit the full{" "}
                            <strong style={{ fontWeight: 800 }}>MRP dashboard</strong>.
                          </p>

                          <table role="presentation" border={0} cellPadding={0} cellSpacing={0}>
                            <tr>
                              <td
                                align="center"
                                {...({ bgcolor: "#FFFFFF" } as any)}
                                style={{
                                  backgroundColor: "#FFFFFF",
                                  borderRadius: "6px",
                                  padding: "6px 14px",
                                }}
                              >
                                <a
                                  href={dashboardUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{
                                    fontFamily: EMAIL_FONT,
                                    fontSize: "11.5px",
                                    fontWeight: 700,
                                    color: "#6b0000",
                                    textDecoration: "none",
                                    display: "inline-block",
                                  }}
                                >
                                  View full dashboard
                                </a>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                {/* -------------------- UNSUBSCRIBE BANNER -------------------- */}
                <tr>
                  <td style={{ padding: "0 32px 28px 32px" }}>
                    <table
                      role="presentation"
                      width="100%"
                      border={0}
                      cellPadding={0}
                      cellSpacing={0}
                      {...({ bgcolor: "#000000" } as any)}
                      style={{
                        backgroundColor: "#000000",
                        borderRadius: "28px",
                        padding: "10px 24px",
                      }}
                    >
                      <tr>
                        {/* Unsubscribe Text Left */}
                        <td align="left" valign="middle">
                          <table role="presentation" border={0} cellPadding={0} cellSpacing={0}>
                            <tr>
                              <td valign="middle" style={{ paddingLeft: "6px", paddingRight: "12px" }}>
                                <table role="presentation" border={0} cellPadding={0} cellSpacing={0}>
                                  <tr>
                                    <td
                                      width="28"
                                      height="28"
                                      align="center"
                                      valign="middle"
                                      {...({ bgcolor: "#b91c1c" } as any)}
                                      style={{
                                        width: "28px",
                                        height: "28px",
                                        backgroundColor: "#b91c1c",
                                        borderRadius: "50%",
                                      }}
                                    >
                                      <img
                                        src={mailIconUrl}
                                        alt=""
                                        width="14"
                                        height="14"
                                        style={{ width: "14px", height: "14px", display: "block", margin: "auto", border: 0 }}
                                      />
                                    </td>
                                  </tr>
                                </table>
                              </td>
                              <td
                                valign="middle"
                                style={{
                                  fontFamily: EMAIL_FONT,
                                  fontSize: "12px",
                                  fontWeight: 500,
                                  color: "#FFFFFF",
                                }}
                              >
                                Manage email notifications in AmpraCore settings.
                              </td>
                            </tr>
                          </table>
                        </td>

                        {/* Vertical Divider & Ampracore Logo Right */}
                        <td align="right" valign="middle" style={{ width: "170px" }}>
                          <table role="presentation" border={0} cellPadding={0} cellSpacing={0} align="right">
                            <tr>
                              <td valign="middle" style={{ paddingRight: "14px" }}>
                                <table role="presentation" border={0} cellPadding={0} cellSpacing={0}>
                                  <tr>
                                    <td
                                      width={1}
                                      height={20}
                                      {...({ bgcolor: "#4B5563" } as any)}
                                      style={{
                                        width: "1px",
                                        height: "20px",
                                        backgroundColor: "#4B5563",
                                        fontSize: 0,
                                        lineHeight: 0,
                                      }}
                                    >
                                      &nbsp;
                                    </td>
                                  </tr>
                                </table>
                              </td>
                              <td valign="middle" style={{ paddingRight: "10px" }}>
                                <img
                                  src={ampracoreLogoUrl}
                                  alt="AmpraCore"
                                  width="115"
                                  style={{ width: "115px", height: "auto", display: "block", border: 0 }}
                                />
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                {/* -------------------- FOOTER CONTACTS -------------------- */}
                <tr>
                  <td style={{ padding: "0 32px 24px 32px", backgroundColor: "#F4F5F7" }}>
                    <div style={{ paddingTop: "16px" }}>
                      <EmailFooterContacts
                        websiteUrl={websiteUrl}
                        phone={phone}
                        address={address}
                        mapsUrl={COMPANY_MAPS_URL}
                        iconWeb={getImg("icon-web.png", "images/social-web.png")}
                        iconPhone={getImg("icon-phone.png", "images/icon-phone.png")}
                        iconPin={getImg("icon-pin.png", "images/icon-pin.png")}
                      />
                    </div>

                    {/* Red Accent Line */}
                    <div style={{ borderBottom: "1.5px solid #b91c1c", margin: "14px 0 10px 0" }} />

                    {/* Revision & Page Info */}
                    <table role="presentation" width="100%" border={0} cellPadding={0} cellSpacing={0}>
                      <tr>
                        <td
                          align="left"
                          style={{
                            fontFamily: EMAIL_FONT,
                            fontSize: "12px",
                            fontWeight: 500,
                            color: "#6B7280",
                          }}
                        >
                          Rev Date : {revDate}
                        </td>
                        <td
                          align="right"
                          style={{
                            fontFamily: EMAIL_FONT,
                            fontSize: "12px",
                            fontWeight: 500,
                            color: "#6B7280",
                          }}
                        >
                          Page 1 of 1
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  );
};

export function renderWeeklyOverviewEmailHtml(props: WeeklyOverviewEmailProps): string {
  const doctype = '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">\n';
  const html = renderToStaticMarkup(<WeeklyOverviewEmail {...props} />);
  return doctype + html.replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
}
