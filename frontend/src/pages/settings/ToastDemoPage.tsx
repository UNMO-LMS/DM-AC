import React from "react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { appToast } from "../../lib/appToast";
import toast from "react-hot-toast";

export const ToastDemoPage: React.FC = () => {
  return (
    <DashboardLayout>
      <div className="max-w-2xl mx-auto p-8 space-y-8">
        <div>
          <h1 className="text-2xl font-bold text-[#1F192F]">Toast design demo</h1>
          <p className="text-sm text-gray-600 mt-2">
            Center iris-open animation · Figma{" "}
            <a
              href="https://www.figma.com/design/dqPt5nxkTeidJ1NTpTFsHW/AMPRACORE-A.?node-id=310-7768"
              className="text-[#a11111] underline"
              target="_blank"
              rel="noreferrer"
            >
              AMPRACORE toast
            </a>
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            className="px-4 py-2.5 rounded-xl bg-[#a11111] text-white text-sm font-semibold hover:bg-[#8a0000]"
            onClick={() => appToast.success("Sales Order updated")}
          >
            Success (text only)
          </button>
          <button
            type="button"
            className="px-4 py-2.5 rounded-xl bg-[#a11111] text-white text-sm font-semibold hover:bg-[#8a0000]"
            onClick={() =>
              appToast.loginSuccess("Logged in successfully", "Welcome back, Hamza!")
            }
          >
            Login style (with check)
          </button>
          <button
            type="button"
            className="px-4 py-2.5 rounded-xl border border-gray-300 text-sm font-semibold hover:bg-gray-50"
            onClick={() => appToast.error("Failed to save Sales Order")}
          >
            Error
          </button>
          <button
            type="button"
            className="px-4 py-2.5 rounded-xl border border-gray-300 text-sm font-semibold hover:bg-gray-50"
            onClick={() => appToast.info("Invoices are created when you dispatch.")}
          >
            Info
          </button>
          <button
            type="button"
            className="px-4 py-2.5 rounded-xl border border-gray-300 text-sm font-semibold hover:bg-gray-50"
            onClick={() => {
              const id = appToast.loading("Sending invoice to Xero…");
              window.setTimeout(() => {
                toast.dismiss(id);
                appToast.success("Invoice created in Xero");
              }, 2000);
            }}
          >
            Loading → success
          </button>
          <button
            type="button"
            className="px-4 py-2.5 rounded-xl border border-gray-300 text-sm font-semibold hover:bg-gray-50"
            onClick={() =>
              toast.success("Shipment recorded and warehouse stock updated.")
            }
          >
            Bridged toast.success()
          </button>
          <button
            type="button"
            className="px-4 py-2.5 rounded-xl border border-gray-300 text-sm font-semibold hover:bg-gray-50 sm:col-span-2"
            onClick={() => toast("Plain toast() call — auto-dismisses in ~3.2s")}
          >
            Plain toast() (info style)
          </button>
        </div>

        <p className="text-xs text-gray-500">
          App routes live under <code className="bg-gray-100 px-1 rounded">/app</code> — this page is{" "}
          <code className="bg-gray-100 px-1 rounded">/app/settings/toast-demo</code>. Success, error,
          info, and plain <code className="bg-gray-100 px-1 rounded">toast()</code> auto-dismiss; loading
          stays until replaced or dismissed.
        </p>
      </div>
    </DashboardLayout>
  );
};
