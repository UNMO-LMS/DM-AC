import React from "react";
import { CheckCircle2, AlertTriangle } from "lucide-react";

interface MiniProgressRecorderProps {
  percentage: number;
  missingFields?: string[];
}

export const MiniProgressRecorder: React.FC<MiniProgressRecorderProps> = ({ percentage, missingFields = [] }) => {
  const isComplete = percentage === 100;
  const isDanger = percentage < 50;
  const bgClass = isComplete ? 'bg-[#22c55e]' : isDanger ? 'bg-red-500' : 'bg-[#f59e0b]';
  const iconColorClass = isDanger ? 'text-red-500' : 'text-[#f59e0b]';

  return (
    <div className="flex flex-col flex-1 w-[130px]">
      <span className="text-[14px] font-bold text-gray-900 mb-1.5">{percentage}%</span>
      <div className="flex items-center gap-3">
        <div className="w-full h-2.5 bg-gray-200 rounded-full overflow-hidden flex-1">
          <div 
            className={`h-full rounded-full transition-all duration-500 ease-out ${bgClass}`}
            style={{ width: `${percentage}%` }}
          />
        </div>
        <div className="flex-shrink-0 relative group flex items-center justify-center">
          {isComplete ? (
            <CheckCircle2 className="w-[18px] h-[18px] text-[#22c55e]" strokeWidth={2.5} />
          ) : (
            <>
              <AlertTriangle className={`w-[18px] h-[18px] ${iconColorClass} cursor-help`} strokeWidth={2.5} />
              {missingFields.length > 0 && (
                <div className="absolute right-0 top-full mt-2 w-48 p-3 bg-gray-900 text-white text-xs rounded-lg shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-[9999] pointer-events-none">
                  <div className="font-bold mb-1 border-b border-gray-700 pb-1">Unfilled Fields:</div>
                  <ul className="list-disc pl-3 space-y-0.5">
                    {missingFields.map((field, i) => (
                      <li key={i} className="text-gray-300">{field}</li>
                    ))}
                  </ul>
                  <div className="absolute -top-1 right-2 w-2 h-2 bg-gray-900 rotate-45"></div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
