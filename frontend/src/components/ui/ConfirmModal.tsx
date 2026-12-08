import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { AlertTriangle, Info, AlertCircle, Package } from 'lucide-react';

interface ConfirmModalProps {
  title: string;
  message?: string;
  children?: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  type?: 'danger' | 'info' | 'warning' | 'success';
  onConfirm?: () => void;
  onCancel?: () => void;
  hideCancel?: boolean;
  /** Wider dialog when showing custom summary content */
  wide?: boolean;
}

const ConfirmModalContent: React.FC<ConfirmModalProps & { onClose: () => void }> = ({
  title,
  message,
  children,
  confirmText = "Yes",
  cancelText = "No",
  type = 'info',
  onConfirm,
  onCancel,
  hideCancel = false,
  onClose,
  wide = false,
}) => {
  const [visible, setVisible] = useState(false);
  const closedRef = React.useRef(false);

  useEffect(() => {
    // Small delay to ensure the DOM is ready for the CSS transition
    requestAnimationFrame(() => setVisible(true));
  }, []);

  const handleClose = (callback?: () => void) => {
    if (closedRef.current) return;
    closedRef.current = true;
    setVisible(false);
    onClose();
    if (callback) {
      setTimeout(() => {
        try {
          callback();
        } catch (e) {
          console.error("ConfirmModal callback error:", e);
        }
      }, 0);
    }
  };

  const isDanger = type === 'danger';
  const isWarning = type === 'warning';
  const isSuccess = type === 'success';
  
  let Icon = Info;
  let iconBgClass = "bg-[#A00000]/10";
  let iconColorClass = "text-[#A00000]";
  let confirmBtnClass = "bg-[#A00000] hover:bg-[#8A0000] focus:ring-[#A00000]/30";

  if (isSuccess) {
    Icon = Package;
    iconBgClass = "bg-emerald-100";
    iconColorClass = "text-emerald-700";
    confirmBtnClass = "bg-emerald-600 hover:bg-emerald-700 focus:ring-emerald-600/30";
  } else if (isDanger) {
    Icon = AlertTriangle;
    iconBgClass = "bg-red-100";
    iconColorClass = "text-red-600";
    confirmBtnClass = "bg-red-600 hover:bg-red-700 focus:ring-red-600/30";
  } else if (isWarning) {
    Icon = AlertCircle;
    iconBgClass = "bg-orange-100";
    iconColorClass = "text-orange-600";
    confirmBtnClass = "bg-orange-500 hover:bg-orange-600 focus:ring-orange-500/30";
  }

  return (
    <div className={`fixed inset-0 z-[99999] flex items-center justify-center p-4 transition-colors duration-300 ${visible ? 'bg-black/50 backdrop-blur-sm' : 'bg-transparent'}`}>
      <div
        className={`relative w-full ${wide ? 'max-w-[430px]' : 'max-w-[360px]'} max-h-[85vh] bg-white shadow-2xl rounded-2xl flex flex-col p-5 sm:p-6 transform transition-all duration-300 ${visible ? 'scale-100 translate-y-0 opacity-100' : 'scale-95 translate-y-8 opacity-0'}`}
      >
        <div className={`flex flex-col min-h-0 flex-1 ${children ? 'items-stretch' : 'items-center text-center'}`}>
          <div className={`flex flex-col items-center text-center shrink-0 ${children ? 'mb-2.5' : ''}`}>
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-3 ${iconBgClass}`}>
              <Icon className={`w-6 h-6 ${iconColorClass}`} />
            </div>
            
            <h3 className="text-gray-900 text-[17px] font-bold mb-1 leading-tight">{title}</h3>
            
            {message && !children && (
              <p className="text-[14px] text-gray-500 mb-6 leading-relaxed">
                {message}
              </p>
            )}
          </div>
          
          {children && (
            <div className="w-full my-2 overflow-y-auto min-h-0 flex-1 custom-scrollbar">
              {children}
            </div>
          )}
          
          <div className={`flex w-full gap-3 shrink-0 ${!message && !children ? 'mt-4' : 'mt-2'}`}>
            {!hideCancel && (
              <button
                onClick={() => handleClose(onCancel)}
                className="flex-1 px-4 py-2.5 text-[14px] font-semibold text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 focus:outline-none focus:ring-4 focus:ring-gray-100 transition-all"
              >
                {cancelText}
              </button>
            )}
            <button
              onClick={() => handleClose(onConfirm)}
              className={`flex-1 px-4 py-2.5 text-[14px] font-bold text-white rounded-xl shadow-sm focus:outline-none focus:ring-4 transition-all ${confirmBtnClass}`}
            >
              {confirmText}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const showConfirmModal = (props: ConfirmModalProps) => {
  const div = document.createElement('div');
  document.body.appendChild(div);
  const root = createRoot(div);
  
  root.render(<ConfirmModalContent {...props} onClose={() => {
    root.unmount();
    div.remove();
  }} />);
};
