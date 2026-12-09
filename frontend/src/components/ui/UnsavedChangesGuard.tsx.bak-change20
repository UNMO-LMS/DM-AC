import React, { type MutableRefObject } from "react";
import { useFormDirty } from "../../hooks/useFormDirty";
import { UnsavedChangesModal } from "./UnsavedChangesModal";

export const UnsavedChangesGuard: React.FC<{
  isDirty: boolean;
  isDirtyRef?: MutableRefObject<boolean>;
}> = ({ isDirty, isDirtyRef }) => {
  const blocker = useFormDirty(isDirty, isDirtyRef);

  const handleSave = () => {
    // Cancel the pending navigation so the modal closes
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

  return (
    <UnsavedChangesModal
      isOpen={blocker.state === "blocked"}
      onCancel={() => blocker.reset?.()}
      onDiscard={() => blocker.proceed?.()}
      onSave={handleSave}
    />
  );
};
