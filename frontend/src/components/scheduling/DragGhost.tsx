import React from "react";
import { createPortal } from "react-dom";
import { GripVertical } from "lucide-react";
import { getJobThemeForAssignment } from "../../lib/entityColor";

interface Props {
  x: number;
  y: number;
  label: string;
  jobId?: number | null;
  parentJobId?: number | null;
  scheduleColorIndex?: number | null;
}

export const DragGhost: React.FC<Props> = ({
  x,
  y,
  label,
  jobId,
  parentJobId,
  scheduleColorIndex,
}) => {
  const jobTheme = getJobThemeForAssignment({
    schedule_color_index: scheduleColorIndex,
    parent_job_id: parentJobId,
    job_id: jobId ?? undefined,
  });
  const color = jobTheme.accentHex;

  return createPortal(
    <div
      style={{
        position: "fixed",
        left: x + 14,
        top: y - 20,
        zIndex: 9999,
        pointerEvents: "none",
        transform: "rotate(2deg)",
        width: 240,
        transition: "none",
      }}
    >
      <div
        style={{
          background: "#fff",
          border: `2px solid ${color}`,
          borderLeftWidth: 5,
          borderRadius: 12,
          padding: "8px 12px",
          boxShadow: `0 8px 32px rgba(0,0,0,0.22), 0 2px 8px rgba(0,0,0,0.12), 0 0 0 3px ${color}22`,
          display: "flex",
          alignItems: "center",
          gap: 8,
          opacity: 0.98,
        }}
      >
        <GripVertical style={{ width: 14, height: 14, color: "#9CA3AF", flexShrink: 0 }} />
        <span
          style={{
            fontSize: 12,
            fontWeight: 600,
            color: "#1F192F",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            flex: 1,
          }}
        >
          {label}
        </span>
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: color,
            flexShrink: 0,
          }}
        />
      </div>
    </div>,
    document.body
  );
};
