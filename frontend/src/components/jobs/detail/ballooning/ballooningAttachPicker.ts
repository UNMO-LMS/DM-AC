import type { RefObject } from "react";
import toast from "react-hot-toast";
import { logBallooning, logBallooningWarn } from "./ballooningDebug";

export function requestPdfAttachPicker(input: {
  uploadInputRef: RefObject<HTMLInputElement | null>;
  reason: string;
  jobId?: number;
}): boolean {
  const { uploadInputRef, reason, jobId } = input;
  logBallooning("attach_picker_request", {
    reason,
    jobId,
    hasInputRef: Boolean(uploadInputRef.current),
  });

  const el = uploadInputRef.current;
  if (!el) {
    logBallooningWarn("attach_picker_blocked_no_input", { reason, jobId });
    toast.error("File picker is not ready. Refresh the page and try again.");
    return false;
  }

  try {
    el.click();
    logBallooning("attach_picker_opened", { reason, jobId });
    return true;
  } catch (err) {
    logBallooningWarn("attach_picker_click_failed", { reason, jobId, error: String(err) });
    toast.error("Could not open the file picker.");
    return false;
  }
}
