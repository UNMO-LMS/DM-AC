import React from "react";
import { Users, AlertTriangle, CheckCircle2 } from "lucide-react";

interface ProgressRecorderProps {
  title: string;
  percentage: number;
  missingFields?: string[];
}

export const ProgressRecorder: React.FC<ProgressRecorderProps> = ({ title, percentage, missingFields = [] }) => {
  const isComplete = percentage === 100;
  const isDanger = percentage < 50;
  const bgClass = isComplete ? 'bg-[#22c55e]' : isDanger ? 'bg-red-500' : 'bg-[#f59e0b]';
  const textClass = isComplete ? 'text-[#22c55e]' : isDanger ? 'text-red-500' : 'text-[#f59e0b]';
  const iconBgClass = isComplete ? 'bg-green-50' : isDanger ? 'bg-red-50' : 'bg-orange-50';

  return (
    <div className="flex flex-col sm:flex-row items-center border rounded-lg bg-white shadow-sm mb-6 w-full">
      {/* Left Section */}
      <div className="flex items-center gap-3 p-4 sm:border-r border-b sm:border-b-0 border-gray-200 min-w-[240px] w-full sm:w-auto">
        <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center flex-shrink-0">
          <Users className="w-5 h-5 text-gray-700" />
        </div>
        <div className="flex flex-col">
          <span className="text-sm font-semibold text-gray-900">{title}</span>
          <span className="text-sm font-medium text-gray-700">Completion</span>
        </div>
      </div>

      {/* Middle Section (Progress) */}
      <div className="flex-1 flex flex-col justify-center px-6 py-4 w-full">
        <div className="flex justify-between items-baseline mb-2">
          <div className="flex flex-col">
            <span className="text-lg font-bold text-gray-900">{percentage}%</span>
            <span className={`text-xs font-semibold ${textClass}`}>
              {isComplete ? 'Completed' : 'Complete'}
            </span>
          </div>
        </div>
        <div className="w-full h-3 bg-gray-200 rounded-full overflow-hidden">
          <div 
            className={`h-full rounded-full transition-all duration-500 ease-out ${bgClass}`}
            style={{ width: `${percentage}%` }}
          />
        </div>
      </div>

      {/* Right Section (Status Icon) */}
      <div className="flex items-center justify-center p-4 min-w-[80px] relative group">
        {isComplete ? (
          <div className="w-10 h-10 rounded-full bg-green-50 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5 text-[#22c55e]" />
          </div>
        ) : (
          <div className={`w-10 h-10 rounded-full ${iconBgClass} flex items-center justify-center cursor-help`}>
            <AlertTriangle className={`w-5 h-5 ${textClass}`} />
            {missingFields.length > 0 && (
              <div className="absolute right-0 top-full mt-2 w-48 p-3 bg-gray-900 text-white text-xs rounded-lg shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50 pointer-events-none">
                <div className="font-bold mb-1 border-b border-gray-700 pb-1">Unfilled Fields:</div>
                <ul className="list-disc pl-3 space-y-0.5">
                  {missingFields.map((field, i) => (
                    <li key={i} className="text-gray-300">{field}</li>
                  ))}
                </ul>
                <div className="absolute -top-1 right-8 w-2 h-2 bg-gray-900 rotate-45"></div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
