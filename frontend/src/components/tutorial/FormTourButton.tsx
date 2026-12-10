import { Map } from "lucide-react";

interface FormTourButtonProps {
  onClick: () => void;
}

export function FormTourButton({ onClick }: FormTourButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-2 px-4 py-2 text-[14px] font-semibold text-[#A00000] bg-red-50 border border-red-100 rounded-full hover:bg-red-100/80 transition-colors"
    >
      <Map className="w-4 h-4" />
      Take a Tour
    </button>
  );
}
