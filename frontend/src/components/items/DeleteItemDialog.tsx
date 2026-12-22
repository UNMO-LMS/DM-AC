import React from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { CatalogItem } from "../../types/item.types";

export interface DeleteTarget {
  id: CatalogItem["id"];
  name: string;
  isGroup: boolean;
}

interface Props {
  target: DeleteTarget | null;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  returnFocusRef: React.RefObject<HTMLButtonElement | null>;
}

export const DeleteItemDialog: React.FC<Props> = ({ target, deleting, onCancel, onConfirm, returnFocusRef }) => (
  <AlertDialog
    open={target !== null}
    onOpenChange={(open) => {
      if (!open && !deleting) onCancel();
    }}
  >
    <AlertDialogContent
      className="text-left"
      onCloseAutoFocus={(e) => {
        e.preventDefault();
        returnFocusRef.current?.focus();
      }}
    >
      <AlertDialogHeader>
        <AlertDialogTitle className="break-words text-gray-900">
          Delete &ldquo;{target?.name}&rdquo;?
        </AlertDialogTitle>
        <AlertDialogDescription className="text-gray-500">
          {target?.isGroup
            ? "This also deletes all sizes with no PO/GRN links. This cannot be undone."
            : "This item will be removed from your item list. This cannot be undone."}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel
          disabled={deleting}
          className="border-gray-300 bg-white text-gray-700 hover:bg-gray-50 hover:text-gray-900"
        >
          Cancel
        </AlertDialogCancel>
        <AlertDialogAction
          disabled={deleting}
          className="bg-[#A00000] font-semibold text-white hover:bg-[#800000]"
          onClick={(e) => {
            // Request poori hone tak dialog khula rahe
            e.preventDefault();
            onConfirm();
          }}
        >
          {deleting ? "Deleting..." : "Delete item"}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);
