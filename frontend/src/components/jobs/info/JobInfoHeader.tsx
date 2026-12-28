import React from "react";
import { Link } from "react-router-dom";
import { Tag } from "antd";
import { AnimatedSelect } from "../../quotations/design/AnimatedSelect";
import "./jobStatusSelect.css";
import { CheckCircle2, CircleDot, Clock, Eye, Loader, Package, PauseCircle } from "lucide-react";
import { isImagePathNormalized, isPdfPathNormalized } from "../../../lib/itemDetailUtils";
import { PdfThumbnail } from "../../shared/PdfThumbnail";
import { AuthenticatedImagePreview } from "../../shared/AuthenticatedImagePreview";
import type { UnifiedJobAttachment } from "../detail/JobAttachmentsTab";

const STATUS_OPTIONS = [
  { value: "Active", tone: "#16a34a", Icon: CircleDot },
  { value: "Pending", tone: "#d97706", Icon: Clock },
  { value: "In Progress", tone: "#2563eb", Icon: Loader },
  { value: "Completed", tone: "#0f766e", Icon: CheckCircle2 },
  { value: "On Hold", tone: "#7c3aed", Icon: PauseCircle },
].map(({ value, tone, Icon }) => ({
  value,
  label: value,
  tone,
  render: (
    <span className="job-status-opt">
      <Icon style={{ color: tone }} aria-hidden />
      {value}
    </span>
  ),
}));

function statusColor(label: string): string {
  const key = label.toLowerCase();
  if (key.includes("complet")) return "success";
  if (key.includes("progress")) return "processing";
  if (key.includes("hold")) return "purple";
  if (key.includes("pending")) return "warning";
  return "default";
}

interface Props {
  title: string;
  sku: string;
  jobCode: React.ReactNode;
  targetItemId: number | string | null | undefined;
  imageSrc: string | null | undefined;
  coverIsPdf: boolean;
  imageAlt: string;
  primaryAtt: UnifiedJobAttachment | null;
  activeImageUrl: string | null;
  statusLocked: boolean;
  statusLabel: string;
  status: string;
  allowComplete?: boolean;
  onStatusChange: (status: string) => void;
}

export const JobInfoHeader: React.FC<Props> = ({
  title,
  sku,
  jobCode,
  targetItemId,
  imageSrc,
  coverIsPdf,
  imageAlt,
  primaryAtt,
  activeImageUrl,
  statusLocked,
  statusLabel,
  status,
  allowComplete = true,
  onStatusChange,
}) => {
  const statusOptions = React.useMemo(
    () =>
      allowComplete || status === "Completed"
        ? STATUS_OPTIONS
        : STATUS_OPTIONS.filter((opt) => opt.value !== "Completed"),
    [allowComplete, status]
  );
  const openImage = () => {
    if (!activeImageUrl) return;
    window.open(activeImageUrl, "_blank", "noopener,noreferrer");
  };

  const placeholder = <Package className="w-8 h-8 text-gray-300" />;
  let cover: React.ReactNode = placeholder;
  if (imageSrc) {
    cover = coverIsPdf ? (
      <PdfThumbnail url={imageSrc} height={88} fit="cover" className="w-full h-full" />
    ) : (
      <AuthenticatedImagePreview url={imageSrc} title={imageAlt} fit="cover" compact className="w-full h-full" />
    );
  } else if (primaryAtt) {
    if (primaryAtt.previewKind === "pdf" || isPdfPathNormalized(primaryAtt.url)) {
      cover = <PdfThumbnail url={primaryAtt.url} height={88} fit="cover" className="w-full h-full" />;
    } else if (
      primaryAtt.previewKind === "image" ||
      isImagePathNormalized(primaryAtt.url) ||
      isImagePathNormalized(primaryAtt.thumbUrl)
    ) {
      cover = (
        <AuthenticatedImagePreview
          url={primaryAtt.thumbUrl || primaryAtt.url}
          title={primaryAtt.label}
          fit="cover"
          compact
          className="w-full h-full"
        />
      );
    }
  }

  return (
    <div className="flex gap-3 items-start">
      <div
        className={`job-info-cover group ${activeImageUrl ? "cursor-pointer" : ""}`}
        onClick={activeImageUrl ? openImage : undefined}
        role={activeImageUrl ? "button" : undefined}
        tabIndex={activeImageUrl ? 0 : undefined}
        onKeyDown={(e) => {
          if (activeImageUrl && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            openImage();
          }
        }}
        title={activeImageUrl ? "Click to open full preview in new tab" : "Item image"}
      >
        {cover}
        {activeImageUrl ? (
          <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
            <Eye className="w-5 h-5 text-white" />
          </div>
        ) : null}
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        {targetItemId ? (
          <Link
            to={`/items/view/${targetItemId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="job-info-title block truncate hover:text-[#A00000]"
            title={`View ${sku}`}
          >
            {title}
          </Link>
        ) : (
          <h2 className="job-info-title truncate">{title}</h2>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <span className="job-info-muted">Job ID:</span>
          <Tag color="red">{jobCode}</Tag>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="job-info-muted">Status:</span>
          {statusLocked ? (
            <Tag
              color={statusColor(statusLabel)}
              icon={statusLabel.toLowerCase().includes("complet") ? <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" /> : undefined}
            >
              {statusLabel}
            </Tag>
          ) : (
            <div className="job-status-dd min-w-[150px] flex-1">
              <AnimatedSelect
                ariaLabel="Job status"
                value={status}
                valueLabel={status}
                options={statusOptions}
                onChange={(v) => onStatusChange(v)}
                itemHeight={32}
                shimmerOnOpenMs={300}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
