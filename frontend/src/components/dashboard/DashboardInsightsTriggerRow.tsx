import { InsightsDrawerTrigger } from "./DashboardInsightsDrawer";

/** Right-aligned drawer icon row — use inside {@link DashboardInsightsDrawer} page content. */
export function DashboardInsightsTriggerRow({ className = "" }: { className?: string }) {
  return (
    <div className={`flex justify-end w-full pb-1 ${className}`}>
      <InsightsDrawerTrigger />
    </div>
  );
}
