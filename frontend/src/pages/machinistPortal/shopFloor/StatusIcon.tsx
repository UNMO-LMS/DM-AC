import { RunnerIcon } from "./RunnerIcon";
import pendingIcon from "../../../assets/jobs/Jobstatus/pending.svg";
import readyIcon from "../../../assets/jobs/Jobstatus/Ready.svg";
import runningIcon from "../../../assets/jobs/Jobstatus/running.svg";
import pauseIcon from "../../../assets/jobs/Jobstatus/pause.svg";
import firstOffIcon from "../../../assets/jobs/Jobstatus/firstoff.svg";
import type { Status, StatusHint } from "./types";

const BY_STATUS: Record<Status, string> = {
  running: runningIcon,
  waiting: firstOffIcon,
  pending: pendingIcon,
  available: readyIcon,
  down: pauseIcon,
};

interface Props {
  status: Status;
  statusHint?: StatusHint;
  size?: number;
}

export function StatusIcon({ status, statusHint, size = 14 }: Props) {
  if (status === "running") return <RunnerIcon size={size} />;
  const src = status === "waiting" && statusHint === "paused" ? pauseIcon : BY_STATUS[status];
  return <img src={src} alt="" aria-hidden="true" width={size} height={size} draggable={false} />;
}
