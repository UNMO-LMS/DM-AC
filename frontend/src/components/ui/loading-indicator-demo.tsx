import LoadingIndicator from "@/components/ui/loading-indicator";

export default function LoadingIndicatorDemo() {
  return (
    <div className="flex flex-col items-start gap-8 md:flex-row md:gap-16">
      <LoadingIndicator type="line-simple" size="md" label="Loading..." />
      <LoadingIndicator type="line-spinner" size="md" label="Loading..." />
      <LoadingIndicator type="dot-circle" size="md" label="Loading..." />
    </div>
  );
}
