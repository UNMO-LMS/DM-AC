import React, { forwardRef, useCallback, useRef, useState } from 'react';

type Variant = 'primary' | 'secondary';

export interface SpotlightButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary = red button (white spotlight), secondary = light button (red spotlight) */
  variant?: Variant;
  /** spotlight radius in px */
  spotlightSize?: number;
}

const SPOTLIGHT_COLOR: Record<Variant, string> = {
  primary: 'rgba(255,255,255,0.30)',
  secondary: 'rgba(160,0,0,0.16)',
};

/**
 * Cursor ke sath chalne wala radial spotlight hover (button-2 effect).
 * Layout/typography/colors caller ki className se aate hain (q-action-btn-* classes
 * waisi hi rehti hain), yeh component sirf hover glow add karta ha.
 */
export const SpotlightButton = forwardRef<HTMLButtonElement, SpotlightButtonProps>(
  (
    {
      variant = 'primary',
      spotlightSize = 90,
      className = '',
      children,
      disabled,
      onMouseMove,
      onMouseEnter,
      onMouseLeave,
      onFocus,
      onBlur,
      ...rest
    },
    forwardedRef
  ) => {
    const innerRef = useRef<HTMLButtonElement | null>(null);
    const [isFocused, setIsFocused] = useState(false);
    const [position, setPosition] = useState({ x: 0, y: 0 });
    const [opacity, setOpacity] = useState(0);

    const setRefs = useCallback(
      (node: HTMLButtonElement | null) => {
        innerRef.current = node;
        if (typeof forwardedRef === 'function') forwardedRef(node);
        else if (forwardedRef) {
          (forwardedRef as React.MutableRefObject<HTMLButtonElement | null>).current = node;
        }
      },
      [forwardedRef]
    );

    const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
      onMouseMove?.(e);
      if (!innerRef.current || isFocused) return;
      const rect = innerRef.current.getBoundingClientRect();
      setPosition({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    };

    const handleFocus = (e: React.FocusEvent<HTMLButtonElement>) => {
      onFocus?.(e);
      // sirf keyboard focus par spotlight ruke, mouse click ke baad nahi atakta
      let keyboard = false;
      try {
        keyboard = e.currentTarget.matches(':focus-visible');
      } catch {
        keyboard = false;
      }
      if (keyboard) {
        setIsFocused(true);
        setOpacity(1);
      }
    };

    const handleBlur = (e: React.FocusEvent<HTMLButtonElement>) => {
      onBlur?.(e);
      setIsFocused(false);
      setOpacity(0);
    };

    const handleMouseEnter = (e: React.MouseEvent<HTMLButtonElement>) => {
      onMouseEnter?.(e);
      setOpacity(1);
    };

    const handleMouseLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
      onMouseLeave?.(e);
      setOpacity(0);
    };

    return (
      <button
        ref={setRefs}
        disabled={disabled}
        onMouseMove={handleMouseMove}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onFocus={handleFocus}
        onBlur={handleBlur}
        className={`relative overflow-hidden ${className}`}
        {...rest}
      >
        <span
          aria-hidden='true'
          className='pointer-events-none absolute -inset-px transition-opacity duration-300'
          style={{
            opacity: disabled ? 0 : opacity,
            background: `radial-gradient(${spotlightSize}px circle at ${position.x}px ${position.y}px, ${SPOTLIGHT_COLOR[variant]}, transparent 70%)`,
          }}
        />
        <span className='relative z-10 inline-flex items-center gap-1.5'>{children}</span>
      </button>
    );
  }
);

SpotlightButton.displayName = 'SpotlightButton';

/** Demo / default export jaisa original button-2 (Click Me) - red theme. */
export const Component = () => (
  <SpotlightButton
    type='button'
    variant='primary'
    className='h-12 px-6 rounded-md border-2 border-[#A00000] bg-[#a00000] font-medium text-white shadow-2xl'
  >
    Click Me
  </SpotlightButton>
);