import { forwardRef } from "react";
import type { JobTravelerData } from "../../../types/jobTraveler.types";
import {
  formatTravelerPriority,
  formatTravelerQuantity,
  stripTravelerNoteTimestamp,
  travelerJobTitle,
  travelerMaterialsList,
} from "../../../lib/jobTravelerFormat";
import { JobTravelerQrCode } from "./JobTravelerQrCode";
import { JobTravelerMaterialsSection } from "./JobTravelerMaterialsSection";
import { JobTravelerOperationsSection } from "./JobTravelerOperationsSection";
import "./jobTravelerDocument.css";

interface Props {
  data: JobTravelerData;
  preview?: boolean;
}

export const JobTravelerDocument = forwardRef<HTMLDivElement, Props>(function JobTravelerDocument(
  { data, preview = false },
  ref
) {
  const title = data.itemTitle || "—";
  const desc = (data.itemDescription || "").trim();
  const note = stripTravelerNoteTimestamp(data.itemNote || "");
  const showDesc = desc && desc.toLowerCase() !== String(title).toLowerCase();
  const materials = travelerMaterialsList(data);

  return (
    <div
      ref={ref}
      className={`job-traveler-doc${preview ? " jt-preview" : ""}`}
      style={preview ? { width: "100%", maxWidth: 794, margin: "0 auto" } : undefined}
    >
      <div className="jt-pdf-page">
        <div className="jt-watermark" aria-hidden>
          <img src="/assets/pdf/si14.png" alt="" />
        </div>
        <div className="jt-top-banner">
          <img src="/assets/pdf/Vector52.png" alt="" />
        </div>

        <div className="jt-body">
          <div className="jt-header">
            <div className="jt-qr-wrap">
              <JobTravelerQrCode url={data.qrUrl} />
              <div className="jt-qr-label">Traveler</div>
            </div>
            <div className="jt-title-block">
              <h1>{travelerJobTitle(data)}</h1>
            </div>
            <div className="jt-logo">
              <img src="/assets/pdf/si13.png" alt="Strategic Innovations" />
            </div>
          </div>

          <div className="jt-customer-row">
            <div className="jt-customer-info">
              <div>
                <span className="jt-lbl">CUSTOMER:</span>{" "}
                <span>{data.customerName || "—"}</span>
              </div>
              <div>
                <span className="jt-lbl">PO #:</span> <span>{data.customerPo || "—"}</span>
              </div>
            </div>
            <div className="jt-stat-boxes">
              <div className="jt-stat-box">
                <div className="jt-stat-cell">
                  <div className="jt-stat-lbl">Production Due</div>
                  <div className="jt-stat-val">{data.productionDueDate || "—"}</div>
                </div>
              </div>
              <div className="jt-stat-box">
                <div className="jt-stat-cell">
                  <div className="jt-stat-lbl">Priority</div>
                  <div className="jt-stat-val">{formatTravelerPriority(data.priority)}</div>
                </div>
              </div>
              <div className="jt-stat-box">
                <div className="jt-stat-cell">
                  <div className="jt-stat-lbl">Quantity</div>
                  <div className="jt-stat-val">{formatTravelerQuantity(data)}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="jt-section-bar">
            <span className="jt-section-bar-text">Item to make</span>
          </div>
          <div className="jt-panel">
            <div className="jt-panel-body">
              <div className="jt-line-title">{title}</div>
              {showDesc ? <div className="jt-line-desc">{desc}</div> : null}
              {note ? (
                <div className="jt-line-note">
                  <strong>NOTE:</strong> {note}
                </div>
              ) : null}
            </div>
            <div className="jt-qty-col">
              <div className="jt-qty-main">{Number(data.quantity).toFixed(2)}</div>
              <div className="jt-qty-sub">{data.quantityUom || "Pieces"}</div>
            </div>
          </div>

          <div className="jt-section-bar">
            <span className="jt-section-bar-text">Material</span>
          </div>
          <JobTravelerMaterialsSection materials={materials} />

          <div className="jt-section-bar">
            <span className="jt-section-bar-text">Operations</span>
          </div>
          <JobTravelerOperationsSection operations={data.operations || []} />
        </div>

        <div className="jt-bottom-banner">
          <img src="/assets/pdf/Vector53.png" alt="" />
        </div>
      </div>
    </div>
  );
});
