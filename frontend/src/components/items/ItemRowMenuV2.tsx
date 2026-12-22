import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Box,
  CheckCircle2,
  Eye,
  MoreVertical,
  Printer,
  Trash2,
} from "lucide-react";
import toast from "react-hot-toast";
import { itemService } from "../../api/itemService";
import { inventoryV2GroupService } from "../../api/inventoryV2GroupService";
import type { CatalogItem } from "../../types/item.types";
import { DeleteItemDialog, type DeleteTarget } from "./DeleteItemDialog";

export type ItemDetailTab =
  | "details"
  | "bom"
  | "routing"
  | "sales"
  | "purchasing"
  | "vendors"
  | "inventory"
  | "quotations"
  | "production"
  | "custom"
  | "certifications"
  | "cadmodel";

interface Props {
  item: CatalogItem;
  mode: "items" | "items-v2" | "inventory" | "inventory-v2";
  onDeleted?: () => void;
}

export const ItemRowMenuV2: React.FC<Props> = ({ item, mode, onDeleted }) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const calculateCoords = useCallback(() => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const menuWidth = 192;
    const menuHeight = menuRef.current?.offsetHeight ?? 120;
    const gap = 6;
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    let top = rect.bottom + gap;
    if (spaceBelow < menuHeight + gap && spaceAbove > menuHeight + gap) {
      top = rect.top - menuHeight - gap;
    } else if (spaceBelow < menuHeight + gap) {
      top = Math.max(8, window.innerHeight - menuHeight - 8);
    }

    const left = Math.min(
      Math.max(8, rect.right - menuWidth),
      window.innerWidth - menuWidth - 8
    );
    setCoords({ top, left });
  }, []);

  useEffect(() => {
    if (!open) return;

    const handleGlobalClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (buttonRef.current && buttonRef.current.contains(target)) return;
      if (menuRef.current && menuRef.current.contains(target)) return;
      setOpen(false);
    };

    const handleScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (menuRef.current?.contains(target ?? null)) return;
      if (buttonRef.current?.contains(target ?? null)) return;
      calculateCoords();
    };

    const handleResize = () => {
      calculateCoords();
    };

    document.addEventListener("mousedown", handleGlobalClick);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleResize);

    return () => {
      document.removeEventListener("mousedown", handleGlobalClick);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleResize);
    };
  }, [open, calculateCoords]);

  useLayoutEffect(() => {
    if (!open) return;
    calculateCoords();
  }, [open, calculateCoords]);

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setOpen((v) => !v);
  };

  const from =
    mode === "inventory-v2"
      ? "inventory-v2"
      : mode === "items-v2"
        ? "items-v2"
        : mode === "inventory"
          ? "inventory"
          : "items";
  const buildViewUrl = (tab?: ItemDetailTab): string => {
    let base =
      mode === "inventory-v2"
        ? `/inventory-v2/view/${item.id}`
        : mode === "items-v2"
          ? `/items-v2/view/${item.id}`
          : `/items/view/${item.id}?from=${from}`;

    if (mode === "inventory-v2" && item.v2GradeHub?.materialGrade) {
      base = `/inventory-v2/view/${item.id}?grade=${encodeURIComponent(item.v2GradeHub.materialGrade)}`;
    }

    if (!tab) return base;

    const joiner = base.includes("?") ? "&" : "?";
    return `${base}${joiner}tab=${tab}`;
  };

  const goView = (tab?: ItemDetailTab) => {
    setOpen(false);
    const url = buildViewUrl(tab);
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleActivate = async () => {
    setOpen(false);
    try {
      await itemService.update(item.id, { status: "Active" });
      item.status = "Active";
      toast.success(`"${item.itemName || item.itemId}" is now Active`);
      onDeleted?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to activate item");
    }
  };

  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Item ko dialog khulte waqt save karte hain, taake list refresh ho to bhi wahi item delete ho
  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    setOpen(false);
    const isGradeHubRow = Boolean(item.v2GradeHub?.materialGrade);
    setDeleteTarget({
      id: item.id,
      name: String(item.itemName || item.itemId),
      isGroup: mode === "inventory-v2" && Boolean(item.isGroup ?? item.is_group) && !isGradeHubRow,
    });
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      if (deleteTarget.isGroup) {
        await inventoryV2GroupService.deleteGroup(deleteTarget.id);
      } else {
        await itemService.remove(deleteTarget.id);
      }
      toast.success("Item deleted");
      onDeleted?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to delete item");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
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
          <MenuItem icon={<Eye className="w-4 h-4" />} label="Item details" onClick={() => goView()} />
          {item.status === "Draft" && (
            <MenuItem
              icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />}
              label="Make Active"
              onClick={handleActivate}
            />
          )}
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
          {!item.v2GradeHub?.materialGrade && (
            <>
              <div className="border-t border-gray-100 my-1" />
              <button
                type="button"
                onClick={handleDelete}
                className="w-full flex items-center gap-2 px-3 py-2 !text-red-600 hover:bg-red-50 text-left [&_svg]:!text-red-600"
              >
                <Trash2 className="w-4 h-4" /> Delete
              </button>
            </>
          )}
        </div>,
        document.body
      )}

      <DeleteItemDialog
        target={deleteTarget}
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        returnFocusRef={buttonRef}
      />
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
