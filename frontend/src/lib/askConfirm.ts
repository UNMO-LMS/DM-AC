import { showConfirmModal } from "../components/ui/ConfirmModal";

/** Promise wrapper around showConfirmModal (true = confirm, false = cancel). */
export function askConfirm(opts: {
  title: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;
  type?: "danger" | "info" | "warning";
}): Promise<boolean> {
  return new Promise((resolve) => {
    showConfirmModal({
      title: opts.title,
      message: opts.message,
      confirmText: opts.confirmText ?? "Yes",
      cancelText: opts.cancelText ?? "No",
      type: opts.type ?? "info",
      onConfirm: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });
}
