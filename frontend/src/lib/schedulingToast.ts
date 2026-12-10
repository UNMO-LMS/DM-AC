import toast from "react-hot-toast";

/** Scheduling board feedback — bottom-right so queue changes are easy to notice. */
export function schedulingToastSuccess(message: string) {
  toast.success(message, { position: "bottom-right", icon: "✓" });
}

export function schedulingToastError(message: string) {
  toast.error(message, { position: "bottom-right" });
}
