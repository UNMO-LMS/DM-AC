import toast from "react-hot-toast";

/** Show scheduling API errors with optional details and resolution steps. */
export function showSchedulingError(err: unknown, fallback = "Scheduling action failed") {
  const data = (err as { response?: { data?: { message?: string; details?: string; resolution?: string } } })
    ?.response?.data;
  const message = data?.message || fallback;
  const extra = [data?.details, data?.resolution].filter(Boolean).join(" ");
  toast.error(extra ? `${message} ${extra}` : message, { duration: 6000 });
}
