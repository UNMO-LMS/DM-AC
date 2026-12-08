import React from "react";
import { useNavigate } from "react-router-dom";
import { getAvatarColor, initialsOf } from "../../lib/tableConfig";
import type { VendorPerformanceRow } from "../../types/goodsReceipt.types";

interface Props {
  rows: VendorPerformanceRow[];
}

export const VendorPerformanceTab: React.FC<Props> = ({ rows }) => {
  const navigate = useNavigate();

  if (rows.length === 0) {
    return (
      <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-12 text-center text-gray-500">
        No vendor performance data available yet. Log goods receipts to see vendor metrics.
      </div>
    );
  }

  return (
    <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm overflow-hidden">
      <div className="px-6 py-5 border-b border-gray-100">
        <h2 className="text-lg font-bold text-gray-900">Vendor Quality Performance</h2>
        <p className="text-sm text-gray-500 mt-0.5">
          Acceptance and rejection rates derived from goods receipt records
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full">
          <thead>
            <tr className="bg-[#FBF9FF] border-b border-gray-100">
              {["Vendor", "GRNs", "Received Qty", "Accepted", "Rejected", "Accept Rate", "Reject Rate"].map(
                (h) => (
                  <th
                    key={h}
                    className="px-5 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-gray-400"
                  >
                    {h}
                  </th>
                )
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {rows.map((v) => (
              <tr
                key={`${v.vendorId ?? v.vendorName}`}
                className="hover:bg-gray-50/80 transition-colors cursor-pointer"
                onClick={() => {
                  if (v.vendorId) navigate(`/vendors/edit/${v.vendorId}`);
                }}
              >
                <td className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
                      style={{ backgroundColor: getAvatarColor(v.vendorName) }}
                    >
                      {initialsOf(v.vendorName)}
                    </div>
                    <div>
                      <div className="font-semibold text-gray-900 text-sm">{v.vendorName}</div>
                      {v.city && <div className="text-xs text-gray-400">{v.city}</div>}
                    </div>
                  </div>
                </td>
                <td className="px-5 py-4 text-sm font-semibold text-gray-700">{v.grnCount}</td>
                <td className="px-5 py-4 text-sm font-semibold text-gray-700">
                  {v.receivedQty.toLocaleString()}
                </td>
                <td className="px-5 py-4 text-sm font-semibold text-green-600">
                  {v.acceptedQty.toLocaleString()}
                </td>
                <td className="px-5 py-4 text-sm font-semibold text-red-500">
                  {v.rejectedQty.toLocaleString()}
                </td>
                <td className="px-5 py-4">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-green-50 text-green-700">
                    {v.acceptanceRate}%
                  </span>
                </td>
                <td className="px-5 py-4">
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${
                      v.rejectionRate > 5 ? "bg-red-50 text-red-600" : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {v.rejectionRate}%
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
