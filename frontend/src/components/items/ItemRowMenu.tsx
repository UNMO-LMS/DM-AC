import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
  Box,
  Eye,
  MoreVertical,
  Printer,
  Trash2,
} from "lucide-react";
import toast from "react-hot-toast";
import { itemService } from "../../api/itemService";
import type { CatalogItem } from "../../types/item.types";

export type ItemDetailTab =
  | "details"
  | "bom"
  | "routing"
  | "sales"
  | "purchasing"
  | "vendors"
  | "inventory"
  | "sizes"
  | "quotations"
  | "production"
  | "custom"
  | "certifications"
  | "cadmodel";

interface Props {
  item: CatalogItem;
  mode: "items" | "inventory";
  onDeleted?: () => void;
}

export const ItemRowMenu: React.FC<Props> = ({ item, mode, onDeleted }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const calculateCoords = () => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const menuWidth = 192; // 48 * 4 = 192px (w-48)
    const estimatedHeight = 220; // estimated height

    const spaceBelow = window.innerHeight - rect.bottom;
    let top = rect.bottom + 4;
    if (spaceBelow < estimatedHeight && rect.top > estimatedHeight) {
      top = rect.top - estimatedHeight - 4;
    }

    // Align right edge of menu with right edge of button (with 8px padding from screen edge)
    const left = Math.min(
      Math.max(8, rect.right - menuWidth),
      window.innerWidth - menuWidth - 8
    );
    setCoords({ top, left });
  };

  useEffect(() => {
    if (!open) return;

    const handleGlobalClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (buttonRef.current && buttonRef.current.contains(target)) return;
      if (menuRef.current && menuRef.current.contains(target)) return;
      setOpen(false);
    };

    const handleScrollOrResize = () => {
      setOpen(false);
    };

    document.addEventListener("mousedown", handleGlobalClick);
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);

    return () => {
      document.removeEventListener("mousedown", handleGlobalClick);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [open]);

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!open) {
      calculateCoords();
    }
    setOpen((v) => !v);
  };

  const from = mode === "inventory" ? "inventory" : "items";
  const viewBase = `/items/view/${item.id}?from=${from}`;

  const goView = (tab?: ItemDetailTab) => {
    setOpen(false);
    navigate(tab ? `${viewBase}&tab=${tab}` : viewBase);
  };

  const handleDelete = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setOpen(false);
    if (!window.confirm(`Delete "${item.itemName || item.itemId}"? This cannot be undone.`)) return;
    try {
      await itemService.remove(item.id);
      toast.success("Item deleted");
      onDeleted?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to delete item");
    }
  };

  return (
    <div className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        ref={buttonRef}
        type="button"
        onClick={handleToggle}
        className="p-1.5 rounded-lg !text-gray-900 hover:!text-black hover:bg-gray-100 transition-colors"
        aria-label="Item actions"
      >
        <MoreVertical className="w-4 h-4 !text-gray-900" />
      </button>

      {open && coords && createPortal(
        <div
          ref={menuRef}
          style={{ position: "fixed", top: coords.top, left: coords.left, zIndex: 99999 }}
          className="w-48 bg-white border border-gray-200 rounded-xl shadow-2xl py-1 text-sm text-gray-700 [&_span]:!text-gray-700 [&_svg]:!text-gray-500 animate-in fade-in zoom-in-95 duration-100"
          onClick={(e) => e.stopPropagation()}
        >
          <MenuItem icon={<Eye className="w-4 h-4" />} label="View Details" onClick={() => goView()} />
          {(item.cadModelCount ?? 0) > 0 && (
            <MenuItem icon={<Box className="w-4 h-4" />} label="View 3D" onClick={() => goView("cadmodel")} />
          )}

          {mode === "inventory" && (
            <MenuItem
              icon={<Printer className="w-4 h-4" />}
              label="Print Label"
              onClick={() => goView("details")}
            />
          )}
          <div className="border-t border-gray-100 my-1" />
          <button
            type="button"
            onClick={handleDelete}
            className="w-full flex items-center gap-2 px-3 py-2 !text-red-600 hover:bg-red-50 text-left [&_svg]:!text-red-600"
          >
            <Trash2 className="w-4 h-4" /> Delete
          </button>
        </div>,
        document.body
      )}
    </div>
  );
};

const MenuItem = ({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={(e) => {
      e.stopPropagation();
      onClick();
    }}
    className="w-full flex items-center gap-2 px-3 py-2 !text-gray-700 hover:bg-gray-50 text-left"
  >
    {icon}
    <span className="!text-gray-700">{label}</span>
  </button>
);
