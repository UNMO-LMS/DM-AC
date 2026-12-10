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
  EmailBadge,
  EmailFooterContacts,
  outlookHeaderVmlOpen,
  outlookHeaderVmlClose,
  priorityBadgeColors,
  statusBadgeColors,
} from "./emailSafe";

export interface RelatedReferenceItem {
  type: "Sales Order" | "Purchase Order" | "Contract Review" | "Job" | "Quotation" | string;
  label: string;
  url?: string;
}

export interface NewTaskEmailProps {
  dateRangeLabel?: string;
  revDate?: string;
  taskTitle: string;
  headerTitleLine1?: string;
  headerTitleLine2?: string;
  headerSubtitle?: string;
  assignedTo?: string;
  dueDate?: string;
  department?: string;
  priority?: string;
  createdBy?: string;
  status?: string;
  description?: string;
  relatedReferences?: RelatedReferenceItem[];
  imageAssets?: Record<string, string>;
  websiteUrl?: string;
  phone?: string;
  address?: string;
}

export const NewTaskEmail: React.FC<NewTaskEmailProps> = ({
  dateRangeLabel = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }),
  revDate = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "2-digit" }),
  taskTitle,
  headerTitleLine1 = "NEW RECORD",
  headerTitleLine2 = "CREATED",
  headerSubtitle = "Summary of newly created record in MRP system.",
  assignedTo,
  dueDate,
  department,
  priority,
  createdBy,
  status,
  description,
  relatedReferences = [],
  imageAssets = {},
  websiteUrl = COMPANY_WEBSITE,
  phone = COMPANY_PHONE,
  address = COMPANY_ADDRESS,
}) => {
  const getImg = (name: string, fallback: string) => imageAssets[name] || fallback;

  const headerBgUrl = getImg("Header.png", "images/Header.png");
  const siWatermarkUrl = getImg("strategic-watermark.png", "images/strategic-watermark.png");
  const dottedWatermarkUrl = getImg("dotted-watermark.png", "images/dotted-watermark.png");

  // Filter Task Details rows that have actual values
  const detailRows = [
    { key: "Title", val: taskTitle, icon: "row-title.png", fallbackIcon: "images/row-title.png" },
    { key: "Assigned To", val: assignedTo, icon: "row-user.png", fallbackIcon: "images/row-user.png" },
    { key: "Due Date", val: dueDate, icon: "row-date.png", fallbackIcon: "images/row-date.png" },
    { key: "Department", val: department, icon: "row-department.png", fallbackIcon: "images/row-department.png" },
    { key: "Priority", val: priority, isPriority: true, icon: "row-priority.png", fallbackIcon: "images/row-priority.png" },
    { key: "Created By", val: createdBy, icon: "row-user.png", fallbackIcon: "images/row-user.png" },
    { key: "Status", val: status, isStatus: true, icon: "row-status.png", fallbackIcon: "images/row-status.png" },
  ].filter((r) => r.val && String(r.val).trim() !== "" && String(r.val).trim() !== "—");

  return (
    <html xmlns="http://www.w3.org/1999/xhtml" {...({ "xmlns:v": "urn:schemas-microsoft-com:vml", "xmlns:o": "urn:schemas-microsoft-com:office:office" } as any)}>
      <head>
        <meta httpEquiv="Content-Type" content="text/html; charset=UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="x-apple-disable-message-reformatting" />
        <meta name="format-detection" content="telephone=no,address=no,email=no,date=no,url=no" />
        <title>New Task Created</title>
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
          New Task Created — {taskTitle}. Summary of task assigned for today.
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
              {/* Main Card — fixed 680px width to match Admin Brief */}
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
                            {headerTitleLine1}
                            <span style={{ color: "#c8102e", display: "block" }}>{headerTitleLine2}</span>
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
                            {headerSubtitle}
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
                        Please take note of the following task that is assigned for today.
                      </p>
                    </div>

                    {/* Section 1: Task Details Table */}
                    {detailRows.length > 0 && (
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
                                Task Details
                              </span>
                            </td>
                            <td valign="middle" style={{ width: "100%", paddingLeft: "18px" }}>
                              <div style={{ borderBottom: "3px solid #A00000", width: "100%" }} />
                            </td>
                          </tr>
                        </table>

                        {/* Task Details Card Grid */}
                        <table
                          role="presentation"
                          width="100%"
                          border={0}
                          cellPadding={0}
                          cellSpacing={0}
                          {...({ bgcolor: "#FFFFFF" } as any)}
                          style={{
                            border: "1px solid #e5e7eb",
                            backgroundColor: "#FFFFFF",
                          }}
                        >
                          <tr>
                            <td style={{ padding: 0 }}>
                          <table
                            role="presentation"
                            width="100%"
                            border={0}
                            cellPadding={0}
                            cellSpacing={0}
                            style={{ width: "100%", borderCollapse: "collapse" }}
                          >
                            <tbody>
                              {detailRows.map((row, idx) => {
                                const isLast = idx === detailRows.length - 1;
                                const borderBottom = isLast ? "none" : "1px solid #eef0f2";

                                return (
                                  <tr key={idx} style={{ height: "46px" }}>
                                    {/* Left Key Column with Red Icon */}
                                    <td
                                      valign="middle"
                                      style={{
                                        width: "35%",
                                        padding: "0 16px",
                                        borderRight: "1px solid #eef0f2",
                                        borderBottom,
                                      }}
                                    >
                                      <table role="presentation" border={0} cellPadding={0} cellSpacing={0}>
                                        <tr>
                                          <td valign="middle" style={{ paddingRight: "10px" }}>
                                            <img
                                              src={getImg(row.icon, row.fallbackIcon)}
                                              alt=""
                                              width={18}
                                              height={18}
                                              style={{ width: "18px", height: "18px", display: "block", border: 0 }}
                                            />
                                          </td>
                                          <td
                                            valign="middle"
                                            style={{
                                              fontFamily: "Arial, Helvetica, sans-serif",
                                              fontSize: "14px",
                                              fontWeight: 600,
                                              color: "#374151",
                                            }}
                                          >
                                            {row.key}
                                          </td>
                                        </tr>
                                      </table>
                                    </td>

                                    {/* Right Value Column */}
                                    <td
                                      valign="middle"
                                      align="right"
                                      style={{
                                        width: "65%",
                                        padding: "0 20px",
                                        borderBottom,
                                        fontFamily: "Arial, Helvetica, sans-serif",
                                        fontSize: "14px",
                                        fontWeight: 500,
                                        color: "#4b5563",
                                      }}
                                    >
                                      {row.isPriority ? (
                                        <EmailBadge
                                          label={String(row.val)}
                                          {...priorityBadgeColors(String(row.val))}
                                        />
                                      ) : row.isStatus ? (
                                        <EmailBadge
                                          label={String(row.val)}
                                          {...statusBadgeColors(String(row.val))}
                                        />
                                      ) : (
                                        <span>{row.val}</span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                            </td>
                          </tr>
                        </table>
                      </div>
                    )}

                    {/* Section 2: Description Section (Rendered if description exists) */}
                    {description && description.trim() !== "" && (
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
                                src={getImg("description-header.png", "images/description-header.png")}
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
                                Description
                              </span>
                            </td>
                            <td valign="middle" style={{ width: "100%", paddingLeft: "18px" }}>
                              <div style={{ borderBottom: "3px solid #A00000", width: "100%" }} />
                            </td>
                          </tr>
                        </table>

                        {/* Description Card */}
                        <table
                          role="presentation"
                          width="100%"
                          border={0}
                          cellPadding={0}
                          cellSpacing={0}
                          {...({ bgcolor: "#FAFAFA" } as any)}
                          style={{
                            backgroundColor: "#FAFAFA",
                            borderLeft: "3px solid #A00000",
                          }}
                        >
                          <tr>
                            <td
                              style={{
                                padding: "16px 20px",
                                fontFamily: "Arial, Helvetica, sans-serif",
                                fontSize: "14px",
                                lineHeight: "1.6",
                                color: "#4b5563",
                              }}
                            >
                              {description}
                            </td>
                          </tr>
                        </table>
                      </div>
                    )}

                    {/* Section 3: Related Reference Section (Rendered if references exist) */}
                    {relatedReferences.length > 0 && (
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
                                src={getImg("related-ref-header.png", "images/related-ref-header.png")}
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
                                Related Reference
                              </span>
                            </td>
                            <td valign="middle" style={{ width: "100%", paddingLeft: "18px" }}>
                              <div style={{ borderBottom: "3px solid #A00000", width: "100%" }} />
                            </td>
                          </tr>
                        </table>

                        {/* Related References Card Grid */}
                        <table
                          role="presentation"
                          width="100%"
                          border={0}
                          cellPadding={0}
                          cellSpacing={0}
                          {...({ bgcolor: "#FFFFFF" } as any)}
                          style={{
                            border: "1px solid #e5e7eb",
                            backgroundColor: "#FFFFFF",
                          }}
                        >
                          <tr>
                            <td style={{ padding: 0 }}>
                          <table
                            role="presentation"
                            width="100%"
                            border={0}
                            cellPadding={0}
                            cellSpacing={0}
                            style={{ width: "100%", borderCollapse: "collapse" }}
                          >
                            <tbody>
                              {relatedReferences.map((ref, idx) => {
                                const isLast = idx === relatedReferences.length - 1;
                                const borderBottom = isLast ? "none" : "1px solid #eef0f2";

                                // Determine icon based on reference type
                                let iconKey = "ref-so.png";
                                const lowerType = ref.type.toLowerCase();
                                if (lowerType.includes("purchase")) iconKey = "ref-po.png";
                                else if (lowerType.includes("contract")) iconKey = "ref-cr.png";
                                else if (lowerType.includes("job")) iconKey = "ref-job.png";
                                else if (lowerType.includes("sales")) iconKey = "ref-so.png";

                                const assetBase = process.env.PUBLIC_APP_URL || process.env.APP_URL || process.env.CLIENT_URL || "http://localhost:3000";
                                const cleanBase = assetBase.replace(/\/$/, "");
                                let targetUrl: string | undefined = ref.url && ref.url !== "#" ? ref.url : undefined;

                                if (!targetUrl) {
                                  const cleanLabel = encodeURIComponent(ref.label.trim());
                                  if (
                                    lowerType.includes("vendor") ||
                                    lowerType.includes("supplier") ||
                                    lowerType.includes("external")
                                  ) {
                                    targetUrl = undefined;
                                  } else if (lowerType.includes("sales")) {
                                    targetUrl = `${cleanBase}/sales-orders?search=${cleanLabel}`;
                                  } else if (lowerType.includes("purchase")) {
                                    targetUrl = `${cleanBase}/purchase-orders?search=${cleanLabel}`;
                                  } else if (lowerType.includes("contract")) {
                                    targetUrl = `${cleanBase}/contract-reviews?search=${cleanLabel}`;
                                  } else if (lowerType.includes("job")) {
                                    targetUrl = `${cleanBase}/jobs?search=${cleanLabel}`;
                                  } else if (lowerType.includes("quotation") || lowerType.includes("quote")) {
                                    targetUrl = `${cleanBase}/quotations?search=${cleanLabel}`;
                                  }
                                }

                                return (
                                  <tr key={idx} style={{ height: "46px" }}>
                                    {/* Entity Type Column with Icon */}
                                    <td
                                      valign="middle"
                                      style={{
                                        width: "45%",
                                        padding: "0 16px",
                                        borderRight: "1px solid #eef0f2",
                                        borderBottom,
                                      }}
                                    >
                                      <table role="presentation" border={0} cellPadding={0} cellSpacing={0}>
                                        <tr>
                                          <td valign="middle" style={{ paddingRight: "10px" }}>
                                            <img
                                              src={getImg(iconKey, `images/${iconKey}`)}
                                              alt=""
                                              width={18}
                                              height={18}
                                              style={{ width: "18px", height: "18px", display: "block", border: 0 }}
                                            />
                                          </td>
                                          <td
                                            valign="middle"
                                            style={{
                                              fontFamily: "Arial, Helvetica, sans-serif",
                                              fontSize: "14px",
                                              fontWeight: 600,
                                              color: "#374151",
                                            }}
                                          >
                                            {ref.type}
                                          </td>
                                        </tr>
                                      </table>
                                    </td>

                                    {/* Entity Label & Dynamic Link / Text Column */}
                                    <td
                                      valign="middle"
                                      align="right"
                                      style={{
                                        width: "55%",
                                        padding: "0 20px",
                                        borderBottom,
                                      }}
                                    >
                                      {targetUrl ? (
                                        <a
                                          href={targetUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          style={{
                                            color: "#A00000",
                                            textDecoration: "underline",
                                            fontFamily: "Arial, Helvetica, sans-serif",
                                            fontSize: "14px",
                                            fontWeight: 700,
                                          }}
                                        >
                                          {ref.label} ›
                                        </a>
                                      ) : (
                                        <span
                                          style={{
                                            color: "#374151",
                                            fontFamily: "Arial, Helvetica, sans-serif",
                                            fontSize: "14px",
                                            fontWeight: 700,
                                          }}
                                        >
                                          {ref.label}
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                            </td>
                          </tr>
                        </table>
                      </div>
                    )}

                    {/* Unsubscribe & Ampracore Bar */}
                    <table
                      role="presentation"
                      width="100%"
                      border={0}
                      cellPadding={0}
                      cellSpacing={0}
                      {...({ bgcolor: "#000000" } as any)}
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
                        <td width="2" valign="middle" {...({ bgcolor: "#FFFFFF" } as any)} style={{ width: "2px", padding: "0", backgroundColor: "#FFFFFF", fontSize: 0, lineHeight: 0 }}>
                          &nbsp;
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
                    className="email-pad"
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
                    <div style={{ borderBottom: "1.5px solid #A00000", margin: "14px 0 10px 0", fontSize: 0, lineHeight: 0 }}>
                      &nbsp;
                    </div>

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

export function renderNewTaskEmailHtml(props: NewTaskEmailProps): string {
  const doctype = '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">\n';
  const html = renderToStaticMarkup(<NewTaskEmail {...props} />);
  return doctype + html.replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
}
