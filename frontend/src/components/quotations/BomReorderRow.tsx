import React, { createContext, useContext } from "react";
import {
  Reorder,
  motion,
  useDragControls,
  useReducedMotion,
  type DragControls,
} from "motion/react";

/**
 * Smooth drag-to-reorder for the BOM list (spring layout animation, lifted row while dragging).
 * Only the grip handle starts a drag, so quantity inputs / clicks keep working.
 * Order is kept in local state exactly like before (no new API calls).
 */

const SPRING = { type: "spring", stiffness: 520, damping: 34, mass: 0.45 } as const;
const INSTANT = { duration: 0 } as const;
const LIFT = {
  scale: 1.012,
  zIndex: 20,
  boxShadow:
    "0 16px 32px -18px rgba(42, 0, 0, 0.5), 0 2px 6px rgba(42, 0, 0, 0.12)",
} as const;

const DragControlsContext = createContext<DragControls | null>(null);

type GroupProps = {
  values: any[];
  onReorder: (next: any[]) => void;
  className?: string;
  children: React.ReactNode;
};

export const BomReorderGroup: React.FC<GroupProps> = ({
  values,
  onReorder,
  className,
  children,
}) => (
  <Reorder.Group
    as="ul"
    axis="y"
    values={values}
    onReorder={onReorder}
    className={className}
  >
    {children}
  </Reorder.Group>
);

type RowProps = {
  value: any;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
  onClick?: React.MouseEventHandler<HTMLLIElement>;
  onMouseEnter?: React.MouseEventHandler<HTMLLIElement>;
  onMouseLeave?: React.MouseEventHandler<HTMLLIElement>;
  onReorderStart?: () => void;
  [key: `data-${string}`]: string | undefined;
};

export const BomReorderRow: React.FC<RowProps> = ({
  value,
  disabled = false,
  className,
  children,
  onReorderStart,
  ...rest
}) => {
  const controls = useDragControls();
  const reduced = useReducedMotion() === true;
  return (
    <DragControlsContext.Provider value={controls}>
      <Reorder.Item
        as="li"
        value={value}
        drag={disabled ? false : "y"}
        dragListener={false}
        dragControls={controls}
        transition={reduced ? INSTANT : SPRING}
        whileDrag={reduced ? undefined : LIFT}
        onDragStart={() => onReorderStart?.()}
        className={className}
        {...rest}
      >
        {children}
      </Reorder.Item>
    </DragControlsContext.Provider>
  );
};

type HandleProps = {
  as?: "div" | "button";
  className?: string;
  title?: string;
  children: React.ReactNode;
};

export const BomDragHandle: React.FC<HandleProps> = ({
  as = "div",
  className,
  title,
  children,
}) => {
  const controls = useContext(DragControlsContext);
  const props: Record<string, unknown> = {
    className,
    title,
    style: { touchAction: "none" },
    // Reordering changes the item, so tag gates treat the handle as an edit.
    "data-tag-editable": "",
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation();
      controls?.start(e);
    },
    onClick: (e: React.MouseEvent) => e.stopPropagation(),
  };
  if (as === "button") props.type = "button";
  return React.createElement(as, props, children);
};

/** Scroll container of the overlay: tells motion about its scroll offset so dragging stays accurate when scrolled. */
export const BomScrollBody: React.FC<React.ComponentProps<typeof motion.div>> = (
  props,
) => <motion.div layoutScroll {...props} />;
