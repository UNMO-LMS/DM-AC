import React from "react";
import { Alert } from "antd";

type NoticeTone = "green" | "amber" | "rose" | "neutral" | "action";

const TYPE: Record<NoticeTone, "success" | "warning" | "error" | "info"> = {
  green: "success",
  amber: "warning",
  rose: "error",
  action: "error",
  neutral: "info",
};

export const Notice: React.FC<{
  tone?: NoticeTone;
  icon?: React.ReactNode;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}> = ({ tone = "neutral", icon, title, children, action }) => (
  <Alert
    className="job-notice"
    type={TYPE[tone]}
    showIcon={Boolean(icon)}
    icon={icon}
    title={title}
    description={
      <>
        {children}
        {action ? <div className="pt-2">{action}</div> : null}
      </>
    }
  />
);
