export function QuotationCompletionBar({
  percentage,
  segments = 7,
}: {
  percentage: number;
  segments?: number;
}) {
  const clamped = Math.max(0, Math.min(100, Number(percentage) || 0));
  const filled = Math.round((clamped / 100) * segments);

  return (
    <div className="w-[420px] max-w-full">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[18px] font-bold text-gray-700">Quotation Completion</span>
        <span className="text-xl font-bold text-[#EE0505]">{Math.round(clamped)}%</span>
      </div>
      <div className="flex gap-1.5">
        {Array.from({ length: segments }).map((_, i) => (
          <div
            key={i}
            className="h-3.5 flex-1 rounded-full"
            style={{
              background:
                i < filled
                  ? "linear-gradient(90deg, #A00000 0%, #FF1111 100%)"
                  : "#D9D9D9",
            }}
          />
        ))}
      </div>
    </div>
  );
}

