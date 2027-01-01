import React from "react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import "./vendorPreview.css";

const Bone: React.FC<{ className: string }> = ({ className }) => <span className={`vp-bone ${className}`} />;

const Card: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="overflow-hidden rounded-[11px] border border-[#E8E8E8] bg-white">
    <div className="flex h-[37px] items-center bg-[#FFF1F2] px-3">
      <Bone className="h-3 w-28" />
    </div>
    <div className="p-[18px]">{children}</div>
  </div>
);

export const CommentsSkeleton: React.FC = () => (
  <div className="flex flex-col gap-4" role="status" aria-label="Loading comments">
    {[0, 1, 2].map((i) => (
      <div key={i} className="flex gap-2.5">
        <Bone className="h-7 w-7 shrink-0 !rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <Bone className="h-2.5 w-24" />
          <Bone className="h-8 w-full" />
        </div>
      </div>
    ))}
  </div>
);

export const VendorPreviewSkeletonBody: React.FC = () => (
  <div
    role="status"
    aria-label="Loading vendor"
    className="grid grid-cols-1 items-start gap-[18px] px-[17px] pt-[22px] pb-6 md:grid-cols-[minmax(0,1fr)_280px] xl:grid-cols-[minmax(0,66.5fr)_minmax(0,33.5fr)]"
  >
    <div className="flex min-w-0 flex-col gap-[13px]">
      <Card>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <Bone className="h-2.5 w-20" />
              <Bone className="h-3.5 w-36 max-w-full" />
            </div>
          ))}
        </div>
      </Card>
      <Card>
        <div className="flex items-center gap-2.5">
          <Bone className="h-8 w-8 !rounded-full" />
          <Bone className="h-3.5 w-32" />
        </div>
      </Card>
      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Bone className="h-[76px] !rounded-[9px]" />
          <Bone className="h-[76px] !rounded-[9px]" />
        </div>
      </Card>
      <Card>
        <Bone className="h-14 w-full !rounded-[9px]" />
      </Card>
    </div>
    <div className="h-[480px] rounded-[11px] border border-[#E5E7EB] bg-white p-4">
      <CommentsSkeleton />
    </div>
  </div>
);

/** Page ka code (lazy chunk) load hote waqt ka poora placeholder */
export const VendorPreviewSkeleton: React.FC = () => (
  <DashboardLayout hideHeader>
  <div className="min-h-full bg-[#F8F9FB]">
    <div className="flex h-[44px] items-center justify-between border-b border-[#E5E7EB] bg-white pl-[26px] pr-[17px]">
      <Bone className="h-4 w-40" />
      <Bone className="h-[27px] w-[100px]" />
    </div>
    <VendorPreviewSkeletonBody />
  </div>
  </DashboardLayout>
);
