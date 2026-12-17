import toast from "react-hot-toast";
import { QuotationAutosaveToast } from "../components/quotations/QuotationAutosaveToast";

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