import toastOriginal, {
  type Toast,
  type Renderable,
  type ValueFunction,
} from "react-hot-toast-original";
import { AmpraToast } from "../components/ui/AmpraToast";

export const TOAST_DURATIONS = {
  success: 3200,
  error: 5000,
  info: 3200,
  default: 3200,
  login: 4000,
  /** Stays until dismissed; promise/loading flows replace it explicitly. */
  loading: Infinity,
} as const;

const topRight = { position: "top-right" as const };

export type AmpraPushOptions = {
  subtitle?: string;
  showIcon?: boolean;
  duration?: number;
  id?: string;
};

function renderAmpra(
  t: Toast,
  variant: "success" | "error" | "info" | "loading" | "default",
  message: string,
  opts?: AmpraPushOptions
) {
  return (
    <AmpraToast
      visible={t.visible}
      variant={variant}
      message={message}
      subtitle={opts?.subtitle}
      showIcon={opts?.showIcon}
      onDismiss={() => toastOriginal.dismiss(t.id)}
    />
  );
}

export function pushCustom(
  variant: "success" | "error" | "info" | "loading" | "default",
  message: string,
  opts?: AmpraPushOptions
) {
  const duration =
    opts?.duration ??
    (variant === "loading"
      ? TOAST_DURATIONS.loading
      : variant === "error"
        ? TOAST_DURATIONS.error
        : TOAST_DURATIONS.success);

  return toastOriginal.custom(
    (t) => renderAmpra(t, variant, message, opts),
    { ...topRight, duration, id: opts?.id }
  );
}

type HotToast = typeof toastOriginal;

function createAmpraToast(base: HotToast): HotToast {
  const patched = ((message: ValueFunction<Renderable, Toast> | Renderable, opts?: Parameters<HotToast>[1]) => {
    if (typeof message === "string") {
      return pushCustom("info", message, {
        duration: typeof opts?.duration === "number" ? opts.duration : TOAST_DURATIONS.info,
        id: opts?.id as string | undefined,
      });
    }
    return base(message, opts);
  }) as HotToast;

  Object.assign(patched, base);

  const nativeSuccess = base.success.bind(base);
  patched.success = ((message, opts) => {
    if (typeof message === "string") {
      return pushCustom("success", message, {
        duration: typeof opts?.duration === "number" ? opts.duration : TOAST_DURATIONS.success,
        id: opts?.id as string | undefined,
      });
    }
    return nativeSuccess(message, opts);
  }) as typeof base.success;

  const nativeError = base.error.bind(base);
  patched.error = ((message, opts) => {
    if (typeof message === "string") {
      return pushCustom("error", message, {
        duration: typeof opts?.duration === "number" ? opts.duration : TOAST_DURATIONS.error,
        id: opts?.id as string | undefined,
      });
    }
    return nativeError(message, opts);
  }) as typeof base.error;

  const nativeLoading = base.loading.bind(base);
  patched.loading = ((message, opts) => {
    if (typeof message === "string") {
      return pushCustom("loading", message, { id: opts?.id as string | undefined });
    }
    return nativeLoading(message, opts);
  }) as typeof base.loading;

  const nativePromise = base.promise.bind(base);
  patched.promise = (promise, msgs, opts) =>
    nativePromise(promise, msgs, {
      ...opts,
      loading: { duration: TOAST_DURATIONS.loading, ...opts?.loading },
      success: { duration: TOAST_DURATIONS.success, ...opts?.success },
      error: { duration: TOAST_DURATIONS.error, ...opts?.error },
    });

  return patched;
}

const toast = createAmpraToast(toastOriginal);

export default toast;
export { toast };

export {
  Toaster,
  ToastBar,
  ToastIcon,
  CheckmarkIcon,
  ErrorIcon,
  LoaderIcon,
  useToaster,
  useToasterStore,
  resolveValue,
} from "react-hot-toast-original";

export type {
  Toast,
  Renderable,
  ValueFunction,
  ToastOptions,
  DefaultToastOptions,
} from "react-hot-toast-original";
