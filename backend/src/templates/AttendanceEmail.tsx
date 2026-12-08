import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  COMPANY_ADDRESS,
  COMPANY_MAPS_URL,
  COMPANY_PHONE,
  COMPANY_WEBSITE,
} from "../constants/company";
import { EMAIL_SAFE_HEAD_CSS, EmailFooterContacts, outlookHeaderVmlOpen, outlookHeaderVmlClose} from "./emailSafe";

export interface AttendanceEmailRow {
  name: string;
  contractualMinutes: number;
  totalMinutes: number;
  overtimeMinutes: number;
}

export interface AttendanceEmailProps {
  dateRangeLabel: string;
  revDate: string;
  totalEmployees: number;
  employeesWithOvertime: number;
  employeesWithAbsences: number;
  totalOvertimeHours: string;
  rows: AttendanceEmailRow[];
  imageAssets?: Record<string, string>;
  websiteUrl?: string;
  phone?: string;
  address?: string;
}

function formatHoursLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const min = Math.floor(minutes % 60);
  if (min === 0) return `${h}h`;
  return `${h}h ${String(min).padStart(2, "0")}m`;
}

function formatOvertimeCell(minutes: number): string {
  if (minutes <= 0) return "—";
  return `+${formatHoursLabel(minutes)}`;
}

export const AttendanceEmail: React.FC<AttendanceEmailProps> = ({
  dateRangeLabel,
  revDate,
  totalEmployees,
  employeesWithOvertime,
  employeesWithAbsences,
  totalOvertimeHours,
  rows,
  imageAssets = {},
  websiteUrl = COMPANY_WEBSITE,
  phone = COMPANY_PHONE,
  address = COMPANY_ADDRESS,
}) => {
  const getImg = (name: string, fallback: string) => imageAssets[name] || fallback;

  const headerBgUrl = getImg("Header.png", "images/Header.png");
  const siWatermarkUrl = getImg("strategic-watermark.png", "images/strategic-watermark.png");
  const dottedWatermarkUrl = getImg("dotted-watermark.png", "images/dotted-watermark.png");

  return (
    <html xmlns="http://www.w3.org/1999/xhtml" {...({ "xmlns:v": "urn:schemas-microsoft-com:vml", "xmlns:o": "urn:schemas-microsoft-com:office:office" } as any)}>
      <head>
        <meta httpEquiv="Content-Type" content="text/html; charset=UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="x-apple-disable-message-reformatting" />
        <title>Time & Attendance Report</title>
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
          Weekly Time & Attendance Report — Summary of clock-in and clock-out hours for Strategic Innovations team.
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
                }}
              >
                {/* 1. Header Hero Banner (Supported by VML for Outlook & HTML background attribute for Thunderbird) */}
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
                    {/* Microsoft Outlook Desktop VML Background Wrapper */}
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
                      {/* Top Row: ONLY Logo is Clickable Link */}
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

                      {/* Middle Row: Live Crisp Selectable HTML Title & Subtitle */}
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
                            TIME & ATTENDANCE
                            <span style={{ color: "#c8102e", display: "block" }}>REPORT</span>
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
                            Summary of time and attendance data recorded via the clock-in and clock-out system.
                          </p>
                        </td>
                      </tr>

                      {/* Bottom Row: Live HTML Reporting Period Box (Bottom Right) */}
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

                    {/* Microsoft Outlook Desktop VML Closing Tag */}
                    <div
                      dangerouslySetInnerHTML={{
                        __html: outlookHeaderVmlClose(),
                      }}
                    />
                  </td>
                </tr>

                {/* 2. Main Body Container with Watermarks (CSS for Gmail/Apple Mail + VML for Outlook Desktop) */}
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
                    {/* Microsoft Outlook Desktop VML Watermarks Fallback */}
                    <div
                      dangerouslySetInnerHTML={{
                        __html: `<!--[if gte mso 9]>
                        <v:image src="${siWatermarkUrl}" style="position:absolute;width:280px;height:280px;top:15px;right:-10px;z-index:-1;" />
                        <v:image src="${dottedWatermarkUrl}" style="position:absolute;width:220px;height:220px;bottom:100px;left:-50px;z-index:-1;" />
                        <v:image src="${dottedWatermarkUrl}" style="position:absolute;width:240px;height:240px;bottom:-100px;right:-50px;z-index:-1;" />
                        <![endif]-->`,
                      }}
                    />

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
                          Dear Accounts,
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
                          maxWidth: "440px",
                        }}
                      >
                        Please take note of the following data collected through the clock-in and clock-out system.
                      </p>
                    </div>

                    {/* 3. Stat Summary Cards Box (Fixed 4 Columns with Soft Red Shadow) */}
                    <table
                      role="presentation"
                      width="100%"
                      border={0}
                      cellPadding={0}
                      cellSpacing={0}
                      style={{
                        backgroundColor: "#FFFFFF",
                        border: "1px solid #f5c6c6",
                        boxShadow: "0px 0px 18px 4px #f0d0d0",
                                                marginBottom: "28px",
                        tableLayout: "fixed",
                      }}
                    >
                      <tr>
                        <td style={{ padding: "20px 0" }}>
                          <table role="presentation" width="100%" border={0} cellPadding={0} cellSpacing={0} style={{ tableLayout: "fixed" }}>
                            <tr>
                              {/* Stat 1: Total Employees */}
                              <td
                                width="25%"
                                align="center"
                                valign="top"
                                style={{ borderRight: "1px solid #ebebeb", padding: "0 8px" }}
                              >
                                <img
                                  src={getImg("TotalEmployees.png", "images/TotalEmployees.png")}
                                  alt="Total Employees"
                                  width={56}
                                  height={56}
                                  style={{ width: "56px", height: "56px", display: "block", margin: "0 auto 10px auto" }}
                                />
                                <div
                                  style={{
                                    fontFamily: "Arial, Helvetica, sans-serif",
                                    fontSize: "14px",
                                    fontWeight: 500,
                                    lineHeight: "18px",
                                    color: "#1f2937",
                                    textAlign: "center",
                                    minHeight: "36px",
                                  }}
                                >
                                  Total Employees
                                </div>
                                <div
                                  style={{
                                    fontFamily: "Arial, Helvetica, sans-serif",
                                    fontSize: "26px",
                                    fontWeight: 700,
                                    lineHeight: "30px",
                                    color: "#A00000",
                                    marginTop: "6px",
                                    textAlign: "center",
                                  }}
                                >
                                  {totalEmployees}
                                </div>
                              </td>

                              {/* Stat 2: Employees with overtime */}
                              <td
                                width="25%"
                                align="center"
                                valign="top"
                                style={{ borderRight: "1px solid #ebebeb", padding: "0 8px" }}
                              >
                                <img
                                  src={getImg("employeeovertime.png", "images/employeeovertime.png")}
                                  alt="Employees with overtime"
                                  width={56}
                                  height={56}
                                  style={{ width: "56px", height: "56px", display: "block", margin: "0 auto 10px auto" }}
                                />
                                <div
                                  style={{
                                    fontFamily: "Arial, Helvetica, sans-serif",
                                    fontSize: "14px",
                                    fontWeight: 500,
                                    lineHeight: "18px",
                                    color: "#1f2937",
                                    textAlign: "center",
                                    minHeight: "36px",
                                  }}
                                >
                                  Employees with overtime
                                </div>
                                <div
                                  style={{
                                    fontFamily: "Arial, Helvetica, sans-serif",
                                    fontSize: "26px",
                                    fontWeight: 700,
                                    lineHeight: "30px",
                                    color: "#A00000",
                                    marginTop: "6px",
                                    textAlign: "center",
                                  }}
                                >
                                  {employeesWithOvertime}
                                </div>
                              </td>

                              {/* Stat 3: Employees with Absences */}
                              <td
                                width="25%"
                                align="center"
                                valign="top"
                                style={{ borderRight: "1px solid #ebebeb", padding: "0 8px" }}
                              >
                                <img
                                  src={getImg("employeeabsent.png", "images/employeeabsent.png")}
                                  alt="Employees with Absences"
                                  width={56}
                                  height={56}
                                  style={{ width: "56px", height: "56px", display: "block", margin: "0 auto 10px auto" }}
                                />
                                <div
                                  style={{
                                    fontFamily: "Arial, Helvetica, sans-serif",
                                    fontSize: "14px",
                                    fontWeight: 500,
                                    lineHeight: "18px",
                                    color: "#1f2937",
                                    textAlign: "center",
                                    minHeight: "36px",
                                  }}
                                >
                                  Employees with Absences
                                </div>
                                <div
                                  style={{
                                    fontFamily: "Arial, Helvetica, sans-serif",
                                    fontSize: "26px",
                                    fontWeight: 700,
                                    lineHeight: "30px",
                                    color: "#A00000",
                                    marginTop: "6px",
                                    textAlign: "center",
                                  }}
                                >
                                  {employeesWithAbsences}
                                </div>
                              </td>

                              {/* Stat 4: Total Overtime hours */}
                              <td width="25%" align="center" valign="top" style={{ padding: "0 8px" }}>
                                <img
                                  src={getImg("totalovertimehours.png", "images/totalovertimehours.png")}
                                  alt="Total Overtime hours"
                                  width={56}
                                  height={56}
                                  style={{ width: "56px", height: "56px", display: "block", margin: "0 auto 10px auto" }}
                                />
                                <div
                                  style={{
                                    fontFamily: "Arial, Helvetica, sans-serif",
                                    fontSize: "14px",
                                    fontWeight: 500,
                                    lineHeight: "18px",
                                    color: "#1f2937",
                                    textAlign: "center",
                                    minHeight: "36px",
                                  }}
                                >
                                  Total Overtime hours
                                </div>
                                <div
                                  style={{
                                    fontFamily: "Arial, Helvetica, sans-serif",
                                    fontSize: "26px",
                                    fontWeight: 700,
                                    lineHeight: "30px",
                                    color: "#A00000",
                                    marginTop: "6px",
                                    textAlign: "center",
                                  }}
                                >
                                  {totalOvertimeHours}
                                </div>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                    {/* 4. Employee Breakdown Section Heading */}
                    <table
                      role="presentation"
                      width="100%"
                      border={0}
                      cellPadding={0}
                      cellSpacing={0}
                      style={{ marginBottom: "18px" }}
                    >
                      <tr>
                        <td width={45} valign="middle">
                          <img
                            src={getImg("employee-breakdown.png", "images/employee-breakdown.png")}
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
                            Employee Breakdown
                          </span>
                        </td>
                        <td valign="middle" style={{ width: "100%", paddingLeft: "18px" }}>
                          <div style={{ borderBottom: "3px solid #A00000", width: "100%" }} />
                        </td>
                      </tr>
                    </table>

                    {/* 5. Employee Breakdown Table */}
                    <table
                      role="presentation"
                      width="100%"
                      border={0}
                      cellPadding={0}
                      cellSpacing={0}
                      style={{
                        width: "100%",
                        marginBottom: "24px",
                        borderCollapse: "separate",
                        borderSpacing: 0,
                        tableLayout: "fixed",
                      }}
                    >
                      <thead>
                        <tr style={{ height: "48px", backgroundColor: "#000000" }}>
                          <th
                            align="left"
                            style={{
                              padding: "0 16px",
                              fontFamily: "Arial, Helvetica, sans-serif",
                              fontSize: "14px",
                              fontWeight: 500,
                              color: "#FFFFFF",
                              width: "30%",
                              borderRight: "1px solid #FFFFFF",
                            }}
                          >
                            Name
                          </th>
                          <th
                            align="center"
                            style={{
                              padding: "0 12px",
                              fontFamily: "Arial, Helvetica, sans-serif",
                              fontSize: "14px",
                              fontWeight: 500,
                              color: "#FFFFFF",
                              width: "25%",
                              borderRight: "1px solid #FFFFFF",
                            }}
                          >
                            Contractual Hours
                          </th>
                          <th
                            align="center"
                            style={{
                              padding: "0 12px",
                              fontFamily: "Arial, Helvetica, sans-serif",
                              fontSize: "14px",
                              fontWeight: 500,
                              color: "#FFFFFF",
                              width: "25%",
                              borderRight: "1px solid #FFFFFF",
                            }}
                          >
                            Worked Hours
                          </th>
                          <th
                            align="center"
                            style={{
                              padding: "0 12px",
                              fontFamily: "Arial, Helvetica, sans-serif",
                              fontSize: "14px",
                              fontWeight: 500,
                              color: "#FFFFFF",
                              width: "20%",
                            }}
                          >
                            Over-Time
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.length === 0 ? (
                          <tr>
                            <td
                              colSpan={4}
                              align="center"
                              style={{
                                padding: "20px",
                                fontFamily: "Arial, Helvetica, sans-serif",
                                fontSize: "14px",
                                color: "#666666",
                                backgroundColor: "#FFFFFF",
                                border: "1px solid #e5e7eb",
                                borderTop: "none",
                              }}
                            >
                              No clock records for this week.
                            </td>
                          </tr>
                        ) : (
                          rows.map((r, i) => {
                            const isLast = i === rows.length - 1;
                            const borderBottom = "1px solid #eef0f2";
                            return (
                              <tr key={i} style={{ height: "46px", backgroundColor: i % 2 === 0 ? "#FFFFFF" : "#fafafa" }}>
                                <td
                                  style={{
                                    padding: "0 16px",
                                    fontFamily: "Arial, Helvetica, sans-serif",
                                    fontSize: "14px",
                                    fontWeight: 500,
                                    color: "#000000",
                                    borderLeft: "1px solid #e5e7eb",
                                    borderRight: "1px solid #eef0f2",
                                    borderBottom,
                                  }}
                                >
                                  {r.name}
                                </td>
                                <td
                                  align="center"
                                  style={{
                                    padding: "0 12px",
                                    fontFamily: "Arial, Helvetica, sans-serif",
                                    fontSize: "14px",
                                    fontWeight: 500,
                                    color: "#000000",
                                    borderRight: "1px solid #eef0f2",
                                    borderBottom,
                                  }}
                                >
                                  {formatHoursLabel(r.contractualMinutes)}
                                </td>
                                <td
                                  align="center"
                                  style={{
                                    padding: "0 12px",
                                    fontFamily: "Arial, Helvetica, sans-serif",
                                    fontSize: "14px",
                                    fontWeight: 500,
                                    color: "#000000",
                                    borderRight: "1px solid #eef0f2",
                                    borderBottom,
                                  }}
                                >
                                  {formatHoursLabel(r.totalMinutes)}
                                </td>
                                <td
                                  align="center"
                                  style={{
                                    padding: "0 12px",
                                    fontFamily: "Arial, Helvetica, sans-serif",
                                    fontSize: "14px",
                                    fontWeight: 600,
                                    color: "#A00000",
                                    borderRight: "1px solid #e5e7eb",
                                    borderBottom,
                                  }}
                                >
                                  {formatOvertimeCell(r.overtimeMinutes)}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>

                    {/* 6. Refactored Unsubscribe & Ampracore Bar */}
                    <table
                      role="presentation"
                      width="100%"
                      border={0}
                      cellPadding={0}
                      cellSpacing={0}
                      style={{
                        backgroundColor: "#000000",
                        borderRadius: "26px",
                        height: "52px",
                        marginBottom: "8px",
                      }}
                    >
                      <tr>
                        {/* Native 36px Red Circle Mail Icon & Text */}
                        <td valign="middle" align="left" style={{ paddingLeft: "12px", paddingRight: "12px" }}>
                          <table role="presentation" border={0} cellPadding={0} cellSpacing={0}>
                            <tr>
                              <td valign="middle" style={{ paddingRight: "12px" }}>
                                <img
                                  src={getImg("mail-outline.png", "images/mail-outline.png")}
                                  alt=""
                                  width={36}
                                  height={36}
                                  style={{
                                    width: "36px",
                                    height: "36px",
                                    display: "block",
                                    border: 0,
                                  }}
                                />
                              </td>
                              <td
                                valign="middle"
                                style={{
                                  fontFamily: "Arial, Helvetica, sans-serif",
                                  fontSize: "13.5px",
                                  fontWeight: 500,
                                  color: "#FFFFFF",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                Manage email notifications in AmpraCore settings.
                              </td>
                            </tr>
                          </table>
                        </td>

                        {/* White Vertical Line */}
                        <td width="2" valign="middle" style={{ padding: "0 10px" }}>
                          <div style={{ width: "2px", height: "30px", backgroundColor: "#FFFFFF" }} />
                        </td>

                        {/* White AMPRACORE Logo (Perfectly Centered Vertically & Horizontally) */}
                        <td valign="middle" align="center" style={{ paddingRight: "20px", paddingLeft: "10px" }}>
                          <a
                            href="https://ampracore.com"
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ textDecoration: "none", display: "inline-block", verticalAlign: "middle" }}
                          >
                            <img
                              src={getImg("ampracorelogo.png", "images/ampracorelogo.png")}
                              alt="AMPRACORE"
                              width={130}
                              style={{ width: "130px", height: "auto", display: "block", border: 0 }}
                            />
                          </a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                {/* 7. Footer Banner */}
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
            </td>
          </tr>
        </table>
      </body>
    </html>
  );
};

export function renderAttendanceEmailHtml(props: AttendanceEmailProps): string {
  const doctype = '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">\n';
  const html = renderToStaticMarkup(<AttendanceEmail {...props} />);
  return doctype + html.replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
}