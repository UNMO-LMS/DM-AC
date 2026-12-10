import toast, { pushCustom, TOAST_DURATIONS, type AmpraPushOptions } from "./ampraHotToast";

type AmpraOptions = AmpraPushOptions;

const PENDING_LOGIN_KEY = "mrp:pending-login-toast";

/** Branded AMPRACORE toasts (Figma). Prefer this over raw react-hot-toast. */
export const appToast = {
  success: (message: string, opts?: AmpraOptions) =>
    pushCustom("success", message, { ...opts, showIcon: opts?.showIcon ?? false }),
  /** Login-style toast with check badge + optional subtitle */
  loginSuccess: (title: string, subtitle?: string) =>
    pushCustom("success", title, {
      subtitle,
      showIcon: true,
      duration: TOAST_DURATIONS.login,
    }),
  error: (message: string, opts?: Omit<AmpraOptions, "showIcon">) =>
    pushCustom("error", message, { ...opts, duration: opts?.duration ?? TOAST_DURATIONS.error }),
  info: (message: string, opts?: AmpraOptions) => pushCustom("info", message, opts),
  loading: (message: string, opts?: Pick<AmpraOptions, "id">) =>
    pushCustom("loading", message, { id: opts?.id }),
  dismiss: (id?: string) => toast.dismiss(id),
  promise: toast.promise,
};

export function showSuccessToast(message: string, opts?: AmpraOptions) {
  return appToast.success(message, opts);
}

/** Queue welcome toast before navigate so it shows on the next screen. */
export function queueLoginSuccessToast(fullName?: string | null) {
  try {
    sessionStorage.setItem(PENDING_LOGIN_KEY, fullName?.trim() ?? "");
  } catch {
    /* private mode / storage blocked */
  }
}

export function flushPendingLoginSuccessToast() {
  try {
    const raw = sessionStorage.getItem(PENDING_LOGIN_KEY);
    if (raw === null) return;
    sessionStorage.removeItem(PENDING_LOGIN_KEY);

    const first = raw.split(/\s+/).filter(Boolean)[0];
    appToast.loginSuccess(
      "Logged in successfully",
      first ? `Welcome back, ${first}!` : "Welcome back!"
    );
  } catch {
    /* ignore */
  }
}
