import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * Catches render-time crashes anywhere in the React tree and shows a readable
 * error instead of a blank white screen. Without this, any thrown error during
 * render unmounts the whole app and the user just sees white.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[ErrorBoundary] Uncaught render error:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#F8FAFC] p-8 text-center">
          <div className="max-w-lg w-full bg-white rounded-lg shadow-[0px_4px_24px_rgba(0,0,0,0.06)] p-8">
            <p className="text-lg font-semibold text-gray-900 mb-2">
              Something went wrong
            </p>
            <p className="text-sm text-gray-500 mb-4">
              The page hit an unexpected error while rendering. The details below
              can help pinpoint the cause.
            </p>
            <pre className="text-left text-xs bg-gray-50 border border-gray-100 rounded-md p-3 overflow-auto max-h-48 text-red-600 whitespace-pre-wrap">
              {this.state.error?.message || "Unknown error"}
            </pre>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 px-4 py-2 bg-[#A00000] text-white rounded-lg text-sm font-semibold hover:bg-[#800000]"
            >
              Reload page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
