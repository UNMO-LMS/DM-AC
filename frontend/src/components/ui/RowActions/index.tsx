import React from "react";
import { Eye, Pencil, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";

interface RowActionsProps {
  viewPath: string;
  editPath: string;
  onDelete: () => void;
}

/** Shared grouped row-action cluster (View / Edit / Delete) used by all lists. */
export const RowActions = ({ viewPath, editPath, onDelete }: RowActionsProps) => {
  const navigate = useNavigate();

  return (
    <div className="inline-flex items-center gap-0.5 bg-white border border-gray-200 rounded-lg px-1.5 py-1 shadow-sm">
      <IconBtn title="View" onClick={() => navigate(viewPath)}>
        <Eye size={14} />
      </IconBtn>
      <IconBtn title="Edit" onClick={() => navigate(editPath)}>
        <Pencil size={14} />
      </IconBtn>
      <div className="w-px h-3.5 bg-gray-200 mx-0.5" />
      <IconBtn title="Delete" onClick={onDelete} danger>
        <Trash2 size={14} />
      </IconBtn>
    </div>
  );
};

const IconBtn = ({
  title,
  onClick,
  danger = false,
  children,
}: {
  title: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) => (
  <button
    title={title}
    onClick={onClick}
    className={`flex items-center p-1.5 rounded-md transition-colors ${
      danger ? "text-red-600 hover:bg-red-50" : "text-gray-500 hover:bg-gray-100"
    }`}
  >
    {children}
  </button>
);
