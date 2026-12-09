import React from "react";
import { AlertTriangle, Save, Trash2 } from "lucide-react";

interface Props {
  isOpen: boolean;
  onCancel: () => void;
  onDiscard: () => void;
  onSave: () => void;
}

export const UnsavedChangesModal: React.FC<Props> = ({
  isOpen,
  onCancel,
  onDiscard,
  onSave,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onCancel} />
      
      <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="p-6">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-yellow-100 rounded-full shrink-0">
              <AlertTriangle className="w-6 h-6 text-yellow-600" />
            </div>
            
            <div className="flex-1 pt-1">
              <h3 className="text-lg font-bold text-gray-900 leading-tight">
                Unsaved Changes
              </h3>
              <p className="mt-2 text-sm text-gray-500 leading-relaxed">
                You have unsaved changes in this form. If you leave now, your changes will be lost. Would you like to save them before leaving?
              </p>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 bg-gray-50 flex flex-col-reverse sm:flex-row justify-end gap-2 border-t border-gray-100">
          <button
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#A00000] w-full sm:w-auto"
          >
            Cancel
          </button>
          <button
            onClick={onDiscard}
            className="flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-red-700 bg-red-50 border border-transparent rounded-lg hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 w-full sm:w-auto"
          >
            <Trash2 className="w-4 h-4" /> Discard
          </button>
          <button
            onClick={onSave}
            className="flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#A00000] border border-transparent rounded-lg hover:bg-[#8A0000] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#A00000] w-full sm:w-auto"
          >
            <Save className="w-4 h-4" /> Save changes
          </button>
        </div>
      </div>
    </div>
  );
};
