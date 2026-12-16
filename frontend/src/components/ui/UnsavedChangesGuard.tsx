import React, { useEffect, useState, type MutableRefObject } from "react";
import { allowNextPageUnload, useFormDirty } from "../../hooks/useFormDirty";
import { UnsavedChangesModal } from "./UnsavedChangesModal";

export const UnsavedChangesGuard: React.FC<{
  isDirty: boolean;
  isDirtyRef?: MutableRefObject<boolean>; onStay?: () => void;
}> = ({ isDirty, isDirtyRef, onStay }) => {
  const blocker = useFormDirty(isDirty, isDirtyRef);
  const [reloadOpen, setReloadOpen] = useState(false);

  // F5 / Ctrl+R / Cmd+R: browser ke native "Reload site?" box ki jagah custom dialog.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const isReloadKey = key === "f5" || ((e.ctrlKey || e.metaKey) && key === "r");
      if (!isReloadKey) return;
      const dirty = isDirty && (isDirtyRef ? Boolean(isDirtyRef.current) : true);
      if (!dirty) return;
      e.preventDefault();
      setReloadOpen(true);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isDirty, isDirtyRef]);

  // form save ho kar clean ho gaya to reload dialog khud band
  useEffect(() => {
    if (!isDirty) setReloadOpen(false);
  }, [isDirty]);

  const handleSave = () => {
    // Cancel the pending navigation so the modal closes
    setReloadOpen(false);
    blocker.reset?.();

    // Trigger the nearest form's submit event
    // We use setTimeout to ensure blocker is fully reset before triggering submit
    setTimeout(() => {
      const form = document.querySelector("form");
      if (form) {
        form.requestSubmit();
      }
    }, 0);
  };

  const handleCancel = () => {
    if (reloadOpen) setReloadOpen(false);
    else { blocker.reset?.(); onStay?.(); }
  };

  const handleDiscard = () => {
    if (reloadOpen) {
      allowNextPageUnload();
      window.location.reload();
    } else {
      blocker.proceed?.();
    }
  };

  return (
    <UnsavedChangesModal
      mode={reloadOpen ? "reload" : "leave"}
      isOpen={reloadOpen || blocker.state === "blocked"}
      onCancel={handleCancel}
      onDiscard={handleDiscard}
      onSave={handleSave}
    />
  );
};
