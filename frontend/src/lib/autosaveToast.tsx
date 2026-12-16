import toast from "react-hot-toast";
import { QuotationAutosaveToast } from "../components/quotations/QuotationAutosaveToast";

/* change51: autosave toast throttle - bar bar na aaye. Pehli save ke delayMs baad sirf 1 toast,
   us dauran ki baqi saves ke liye koi extra toast nahi. */
const throttledAutosaveTimers = new Map<string, ReturnType<typeof setTimeout>>();
export const AUTOSAVE_TOAST_DELAY_MS = 30000; // 30 sec (1 min chahiye to 60000)
export function notifyAutosavedThrottled(
  message: string,
  toastId = "form-autosave",
  delayMs = AUTOSAVE_TOAST_DELAY_MS
) {
  if (throttledAutosaveTimers.has(toastId)) return;
  const timer = setTimeout(() => {
    throttledAutosaveTimers.delete(toastId);
    toast.success(message, { id: toastId });
  }, delayMs);
  throttledAutosaveTimers.set(toastId, timer);
}

/** Stable toast so rapid autosaves replace rather than stack. */
export function notifyAutosaved(message: string, toastId = "form-autosave") {
  toast.success(message, { id: toastId });
}

/** Quotation form autosave — bottom-right slide-in (Figma 784-37780). */
export function notifyQuotationAutosaved(
  _message = "Quotation saved successfully",
  toastId = "quotation-autosave"
) {
  toast.custom(
    (t) => (
      <QuotationAutosaveToast
        visible={t.visible}
        onDismiss={() => toast.dismiss(t.id)}
      />
    ),
    {
      id: toastId,
      position: "top-center", // autosave-top (change1): global top Toaster use hota hai
      duration: 3800,
    }
  );
}