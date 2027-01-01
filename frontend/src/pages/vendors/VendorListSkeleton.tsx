import React from "react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import "./vendorPreview.css";

const Bone: React.FC<{ className: string }> = ({ className }) => <span className={`vp-bone ${className}`} />;

// Columns ki width VendorDashboard ki table jaisi
const COLUMNS = ["min-w-[230px]", "w-[190px]", "w-[155px]", "w-[120px]", "w-[105px]", "w-[155px]", "w-[116px]"];

const cell = (col: number) => {
  if (col === 0)
    return (
      <div className="flex items-center gap-2.5">
        <Bone className="h-7 w-7 shrink-0 !rounded-full" />
        <div className="flex flex-col gap-1.5">
          <Bone className="h-3 w-28" />
          <Bone className="h-2.5 w-16" />
        </div>
      </div>
    );
  if (col === 1)
    return (
      <div className="flex flex-col gap-1.5">
        <Bone className="h-3 w-24" />
        <Bone className="h-2.5 w-36" />
      </div>
    );
  if (col === 5)
    return (
      <div className="flex w-[130px] flex-col gap-2">
        <Bone className="h-3 w-9" />
        <Bone className="h-2.5 w-full !rounded-full" />
      </div>
    );
  if (col === 6)
    return (
      <div className="flex justify-center gap-3">
        <Bone className="h-4 w-4" />
        <Bone className="h-4 w-4" />
        <Bone className="h-4 w-4" />
      </div>
    );
  return <Bone className={`h-3 ${col === 2 ? "w-28" : "w-12"}`} />;
};

/** Vendor Management ke layout jaisa shimmer placeholder */
export const VendorListSkeleton: React.FC = () => (
  <DashboardLayout hideHeader>
    <div
      role="status"
      aria-label="Loading vendors"
      className="mx-auto flex w-full min-w-0 max-w-[1600px] flex-col gap-4 px-4 py-5 sm:px-6 lg:px-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Bone className="h-7 w-60" />
        <div className="flex items-center gap-2.5">
          <Bone className="h-9 w-28 !rounded-lg" />
          <Bone className="hidden h-9 w-40 !rounded-lg md:block" />
          <Bone className="h-9 w-9 !rounded-lg" />
          <Bone className="h-9 w-24 !rounded-lg" />
          <Bone className="h-9 w-28 !rounded-lg" />
        </div>
      </div>

      <div className="grid w-full min-w-0 grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex min-h-[124px] flex-col justify-between rounded-[12px] border border-gray-200 bg-white p-4">
            <div className="flex justify-between gap-2">
              <div className="flex flex-col gap-2">
                <Bone className="h-3 w-20" />
                <Bone className="h-6 w-12" />
              </div>
              <Bone className="h-3 w-20" />
            </div>
            <Bone className="h-8 w-full" />
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2.5 sm:flex-row">
        <Bone className="h-10 flex-1 !rounded-lg" />
        <Bone className="h-10 w-full !rounded-lg sm:w-[126px]" />
      </div>

      <div className="overflow-hidden rounded-[12px] border border-gray-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-gray-200">
                {COLUMNS.map((width, i) => (
                  <th key={i} className={`border-r border-gray-100 px-4 py-4 text-left last:border-r-0 ${width}`}>
                    <Bone className="h-3 w-16" />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {Array.from({ length: 8 }, (_, row) => (
                <tr key={row}>
                  {COLUMNS.map((_, col) => (
                    <td key={col} className="h-[70px] border-r border-gray-100 px-4 py-3 align-middle last:border-r-0">
                      {cell(col)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </DashboardLayout>
);
