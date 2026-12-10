import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  COMPANY_ADDRESS,
  COMPANY_MAPS_URL,
  COMPANY_PHONE,
  COMPANY_WEBSITE,
} from "../constants/company";
import { EMAIL_SAFE_HEAD_CSS, EmailFooterContacts, outlookHeaderVmlOpen, outlookHeaderVmlClose} from "./emailSafe";

export interface PurchaseOrderRow {
  poNo: string;
  itemName: string;
  eta: string;
  quantity: number | string;
  receivingStatus?: string;
}

export interface SalesOrderRow {
  soNo: string;
  itemName: string;
  quantity: number | string;
  value: string;
}

export interface EmployeeOnLeaveRow {
  name: string;
  department: string;
  leaveType: string;
  notes: string;
}

export interface ContractReviewRow {
  crNo: string;
  customer: string;
  daysPending: number | string;
  responsible: string;
}

export interface MeetingDueRow {
  title: string;
  time: string;
  type: string;
}

export interface DailyAdminBriefEmailProps {
  dateRangeLabel: string;
  revDate: string;
  purchaseOrders: PurchaseOrderRow[];
  salesOrders: SalesOrderRow[];
  employeesOnLeave: EmployeeOnLeaveRow[];
  contractReviews: ContractReviewRow[];
  meetingsDue?: MeetingDueRow[];
  imageAssets?: Record<string, string>;
  websiteUrl?: string;
  phone?: string;
  address?: string;
}

export const DailyAdminBriefEmail: React.FC<DailyAdminBriefEmailProps> = ({
  dateRangeLabel,
  revDate,
  purchaseOrders = [],
  salesOrders = [],
  employeesOnLeave = [],
  contractReviews = [],
  meetingsDue = [],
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
        <title>Daily Admin Brief</title>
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
          Daily Admin Brief — Summary of task assigned that are expected for today.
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
                {/* 1. Header Hero Banner (VML Outlook + HTML background attribute Thunderbird) */}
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
                            DAILY ADMIN
                            <span style={{ color: "#c8102e", display: "block" }}>BRIEF</span>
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
                            Summary of task Assigned that are expected for today.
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
                          Dear Team,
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
                        Please take note of the following task that are expected for today.
                      </p>
                    </div>

                    {/* Section 1: Purchase Order Table */}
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
                              src={getImg("po-icon.png", "images/de0e9160c084b55b3d8b28bd33eba938.png")}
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
                              Warehouse Arrivals
                            </span>
                          </td>
                          <td valign="middle" style={{ width: "100%", paddingLeft: "18px" }}>
                            <div style={{ borderBottom: "3px solid #A00000", width: "100%" }} />
                          </td>
                        </tr>
                      </table>

                      <table
                        role="presentation"
                        width="100%"
                        border={0}
                        cellPadding={0}
                        cellSpacing={0}
                        style={{
                          width: "100%",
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
                                width: "22%",
                                borderRight: "1px solid #FFFFFF",
                              }}
                            >
                              PO.No
                            </th>
                            <th
                              align="center"
                              style={{
                                padding: "0 12px",
                                fontFamily: "Arial, Helvetica, sans-serif",
                                fontSize: "14px",
                                fontWeight: 500,
                                color: "#FFFFFF",
                                width: "38%",
                                borderRight: "1px solid #FFFFFF",
                              }}
                            >
                              Item Name
                            </th>
                            <th
                              align="center"
                              style={{
                                padding: "0 12px",
                                fontFamily: "Arial, Helvetica, sans-serif",
                                fontSize: "14px",
                                fontWeight: 500,
                                color: "#FFFFFF",
                                width: "22%",
                                borderRight: "1px solid #FFFFFF",
                              }}
                            >
                              ETA / Status
                            </th>
                            <th
                              align="center"
                              style={{
                                padding: "0 12px",
                                fontFamily: "Arial, Helvetica, sans-serif",
                                fontSize: "14px",
                                fontWeight: 500,
                                color: "#FFFFFF",
                                width: "18%",
                              }}
                            >
                              Pending Qty
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {purchaseOrders.length === 0 ? (
                            <tr>
                              <td
                                colSpan={4}
                                align="center"
                                style={{
                                  padding: "18px",
                                  fontFamily: "Arial, Helvetica, sans-serif",
                                  fontSize: "14px",
                                  color: "#666666",
                                  backgroundColor: "#FFFFFF",
                                  border: "1px solid #e5e7eb",
                                  borderTop: "none",
                                }}
                              >
                                No warehouse arrivals pending GRN.
                              </td>
                            </tr>
                          ) : (
                            purchaseOrders.map((r, i) => {
                              const isLast = i === purchaseOrders.length - 1;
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
                                    {r.poNo}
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
                                    {r.itemName}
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
                                    {r.eta}
                                    {r.receivingStatus ? (
                                      <div style={{ fontSize: "11px", color: "#A00000", fontWeight: 600, marginTop: "2px" }}>
                                        {r.receivingStatus}
                                      </div>
                                    ) : null}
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
                                    {r.quantity}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Section 1b: Meetings / Tasks due today */}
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
                              src={getImg("leave-icon.png", "images/de0e9160c084b55b3d8b28bd33eba938.png")}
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
                              Meetings &amp; Tasks Due
                            </span>
                          </td>
                          <td valign="middle" style={{ width: "100%", paddingLeft: "18px" }}>
                            <div style={{ borderBottom: "3px solid #A00000", width: "100%" }} />
                          </td>
                        </tr>
                      </table>

                      <table
                        role="presentation"
                        width="100%"
                        border={0}
                        cellPadding={0}
                        cellSpacing={0}
                        style={{
                          width: "100%",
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
                                width: "55%",
                                borderRight: "1px solid #FFFFFF",
                              }}
                            >
                              Title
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
                                borderRight: "1px solid #FFFFFF",
                              }}
                            >
                              Type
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
                              }}
                            >
                              Time
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {meetingsDue.length === 0 ? (
                            <tr>
                              <td
                                colSpan={3}
                                align="center"
                                style={{
                                  padding: "18px",
                                  fontFamily: "Arial, Helvetica, sans-serif",
                                  fontSize: "14px",
                                  color: "#666666",
                                  backgroundColor: "#FFFFFF",
                                  border: "1px solid #e5e7eb",
                                  borderTop: "none",
                                }}
                              >
                                No meetings or tasks due today.
                              </td>
                            </tr>
                          ) : (
                            meetingsDue.map((r, i) => {
                              const isLast = i === meetingsDue.length - 1;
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
                                    {r.title}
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
                                    {r.type}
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
                                    {r.time}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Section 2: Sales Order Table */}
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
                              src={getImg("so-icon.png", "images/0ae8fda4b09cf6532ad2915d18d78209.png")}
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
                              Sales Order
                            </span>
                          </td>
                          <td valign="middle" style={{ width: "100%", paddingLeft: "18px" }}>
                            <div style={{ borderBottom: "3px solid #A00000", width: "100%" }} />
                          </td>
                        </tr>
                      </table>

                      <table
                        role="presentation"
                        width="100%"
                        border={0}
                        cellPadding={0}
                        cellSpacing={0}
                        style={{
                          width: "100%",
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
                                width: "22%",
                                borderRight: "1px solid #FFFFFF",
                              }}
                            >
                              SO.No
                            </th>
                            <th
                              align="center"
                              style={{
                                padding: "0 12px",
                                fontFamily: "Arial, Helvetica, sans-serif",
                                fontSize: "14px",
                                fontWeight: 500,
                                color: "#FFFFFF",
                                width: "38%",
                                borderRight: "1px solid #FFFFFF",
                              }}
                            >
                              Item Name
                            </th>
                            <th
                              align="center"
                              style={{
                                padding: "0 12px",
                                fontFamily: "Arial, Helvetica, sans-serif",
                                fontSize: "14px",
                                fontWeight: 500,
                                color: "#FFFFFF",
                                width: "18%",
                                borderRight: "1px solid #FFFFFF",
                              }}
                            >
                              Quantity
                            </th>
                            <th
                              align="center"
                              style={{
                                padding: "0 12px",
                                fontFamily: "Arial, Helvetica, sans-serif",
                                fontSize: "14px",
                                fontWeight: 500,
                                color: "#FFFFFF",
                                width: "22%",
                              }}
                            >
                              Value
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {salesOrders.length === 0 ? (
                            <tr>
                              <td
                                colSpan={4}
                                align="center"
                                style={{
                                  padding: "18px",
                                  fontFamily: "Arial, Helvetica, sans-serif",
                                  fontSize: "14px",
                                  color: "#666666",
                                  backgroundColor: "#FFFFFF",
                                  border: "1px solid #e5e7eb",
                                  borderTop: "none",
                                }}
                              >
                                No sales orders shipping today.
                              </td>
                            </tr>
                          ) : (
                            salesOrders.map((r, i) => {
                              const isLast = i === salesOrders.length - 1;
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
                                    {r.soNo}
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
                                    {r.itemName}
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
                                    {r.quantity}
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
                                    {r.value}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Section 3: Employee on Leave Table */}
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
                              src={getImg("leave-icon.png", "images/744b86eca550d84438b21720213ab4c7.png")}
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
                              Employee on Leave
                            </span>
                          </td>
                          <td valign="middle" style={{ width: "100%", paddingLeft: "18px" }}>
                            <div style={{ borderBottom: "3px solid #A00000", width: "100%" }} />
                          </td>
                        </tr>
                      </table>

                      <table
                        role="presentation"
                        width="100%"
                        border={0}
                        cellPadding={0}
                        cellSpacing={0}
                        style={{
                          width: "100%",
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
                                width: "25%",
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
                              Department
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
                              Leave Type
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
                              }}
                            >
                              Notes
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {employeesOnLeave.length === 0 ? (
                            <tr>
                              <td
                                colSpan={4}
                                align="center"
                                style={{
                                  padding: "18px",
                                  fontFamily: "Arial, Helvetica, sans-serif",
                                  fontSize: "14px",
                                  color: "#666666",
                                  backgroundColor: "#FFFFFF",
                                  border: "1px solid #e5e7eb",
                                  borderTop: "none",
                                }}
                              >
                                No employees on leave today.
                              </td>
                            </tr>
                          ) : (
                            employeesOnLeave.map((r, i) => {
                              const isLast = i === employeesOnLeave.length - 1;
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
                                    {r.department}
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
                                    {r.leaveType}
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
                                    {r.notes}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Section 4: Contract Review Table */}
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
                              src={getImg("contract-icon.png", "images/ac73ec2094bf948086bba995cdd7d72b.png")}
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
                              Contract Review
                            </span>
                          </td>
                          <td valign="middle" style={{ width: "100%", paddingLeft: "18px" }}>
                            <div style={{ borderBottom: "3px solid #A00000", width: "100%" }} />
                          </td>
                        </tr>
                      </table>

                      <table
                        role="presentation"
                        width="100%"
                        border={0}
                        cellPadding={0}
                        cellSpacing={0}
                        style={{
                          width: "100%",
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
                                width: "22%",
                                borderRight: "1px solid #FFFFFF",
                              }}
                            >
                              CR.No
                            </th>
                            <th
                              align="center"
                              style={{
                                padding: "0 12px",
                                fontFamily: "Arial, Helvetica, sans-serif",
                                fontSize: "14px",
                                fontWeight: 500,
                                color: "#FFFFFF",
                                width: "33%",
                                borderRight: "1px solid #FFFFFF",
                              }}
                            >
                              Customer
                            </th>
                            <th
                              align="center"
                              style={{
                                padding: "0 12px",
                                fontFamily: "Arial, Helvetica, sans-serif",
                                fontSize: "14px",
                                fontWeight: 500,
                                color: "#FFFFFF",
                                width: "22%",
                                borderRight: "1px solid #FFFFFF",
                              }}
                            >
                              Days Pending
                            </th>
                            <th
                              align="center"
                              style={{
                                padding: "0 12px",
                                fontFamily: "Arial, Helvetica, sans-serif",
                                fontSize: "14px",
                                fontWeight: 500,
                                color: "#FFFFFF",
                                width: "23%",
                              }}
                            >
                              Responsible
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {contractReviews.length === 0 ? (
                            <tr>
                              <td
                                colSpan={4}
                                align="center"
                                style={{
                                  padding: "18px",
                                  fontFamily: "Arial, Helvetica, sans-serif",
                                  fontSize: "14px",
                                  color: "#666666",
                                  backgroundColor: "#FFFFFF",
                                  border: "1px solid #e5e7eb",
                                  borderTop: "none",
                                }}
                              >
                                No pending contract reviews.
                              </td>
                            </tr>
                          ) : (
                            contractReviews.map((r, i) => {
                              const isLast = i === contractReviews.length - 1;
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
                                    {r.crNo}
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
                                    {r.customer}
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
                                    {r.daysPending}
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
                                    {r.responsible}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Unsubscribe & Ampracore Bar */}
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

                {/* Footer Banner */}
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

export function renderDailyAdminBriefEmailHtml(props: DailyAdminBriefEmailProps): string {
  const doctype = '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">\n';
  const html = renderToStaticMarkup(<DailyAdminBriefEmail {...props} />);
  return doctype + html.replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
}
