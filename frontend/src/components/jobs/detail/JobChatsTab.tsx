import React from "react";
import { Tag } from "antd";
import { JobChatPanel } from "../../chat/JobChatPanel";
import type { JobOperationJob } from "../../../types/job.types";

interface Props {
  jobId: number | string;
  operations: JobOperationJob[];
  /** true jab header wala chat popup khula ho (dono ek hi chat context use karte hain) */
  paused: boolean;
}

export const JobChatsTab: React.FC<Props> = ({ jobId, operations, paused }) => (
  <div className={`job-chats ${operations.length ? "" : "no-ops"}`}>
    {operations.length > 0 && (
      <ul className="job-chats-ops">
        {operations.map((op) => (
          <li key={op.id}>
            <strong>{op.operation_name || "Operation"}</strong>
            <Tag>{op.display_status || op.scheduling_status || op.status || "Pending"}</Tag>
          </li>
        ))}
      </ul>
    )}
    <div className="job-chats-thread">
      {paused ? <p>Chat popup khula hai.</p> : <JobChatPanel jobId={jobId} />}
    </div>
  </div>
);
