import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertTriangle } from 'lucide-react';

interface MiniProgressRecorderProps {
  percentage: number;
  missingFields?: string[];
}

export const MiniProgressRecorder: React.FC<MiniProgressRecorderProps> = ({ percentage, missingFields = [] }) => {
  const isComplete = percentage === 100;
  const isDanger = percentage < 50;
  const bgClass = isComplete ? 'bg-[#22c55e]' : isDanger ? 'bg-red-500' : 'bg-[#f59e0b]';
  const iconColorClass = isDanger ? 'text-red-500' : 'text-[#f59e0b]';
  // Tooltip body ma portal hota hai, warna table ka overflow usay kaat deta hai
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const show = (e: React.SyntheticEvent<HTMLElement>) => setAnchor(e.currentTarget.getBoundingClientRect());
  const hide = () => setAnchor(null);

  useEffect(() => {
    if (!anchor) return;
    window.addEventListener('scroll', hide, true);
    return () => window.removeEventListener('scroll', hide, true);
  }, [anchor]);

  // Upar jagah kam ho to tooltip icon ke neeche khulta hai
  const below = anchor ? anchor.top < 60 + missingFields.length * 18 : false;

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
        <div className="flex-shrink-0 flex items-center justify-center">
          {isComplete ? (
            <CheckCircle2 className="w-[18px] h-[18px] text-[#22c55e]" strokeWidth={2.5} />
          ) : (
            <span tabIndex={0} className="flex" onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}>
              <AlertTriangle className={`w-[18px] h-[18px] ${iconColorClass} cursor-help`} strokeWidth={2.5} />
            </span>
          )}
        </div>
      </div>
      {anchor &&
        missingFields.length > 0 &&
        createPortal(
          <div
            role="tooltip"
            className="fixed w-48 p-3 bg-gray-900 text-white text-xs rounded-lg shadow-xl z-[9999] pointer-events-none overflow-hidden"
            style={{
              left: Math.max(8, anchor.right - 192),
              ...(below ? { top: anchor.bottom + 8 } : { bottom: window.innerHeight - anchor.top + 8 }),
              maxHeight: (below ? window.innerHeight - anchor.bottom : anchor.top) - 16,
            }}
          >
            <div className="font-bold mb-1 border-b border-gray-700 pb-1">Unfilled Fields:</div>
            <ul className="list-disc pl-3 space-y-0.5">
              {missingFields.map((field, i) => (
                <li key={i} className="text-gray-300">{field}</li>
              ))}
            </ul>
          </div>,
          document.body
        )}
    </div>
  );
};
