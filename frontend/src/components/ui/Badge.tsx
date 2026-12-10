import React, { type HTMLAttributes } from 'react';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: 'success' | 'warning' | 'error' | 'info' | 'default';
}

export const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className = '', variant = 'default', children, ...props }, ref) => {
    
    const baseStyles = "inline-flex items-center px-2.5 py-1 text-xs font-medium rounded-full";
    
    const variants = {
      success: "bg-green-50 text-green-700",
      warning: "bg-yellow-50 text-yellow-700",
      error: "bg-red-50 text-red-700",
      info: "bg-blue-50 text-blue-700",
      default: "bg-gray-100 text-gray-700",
    };

    return (
      <span
        ref={ref}
        className={`${baseStyles} ${variants[variant]} ${className}`}
        {...props}
      >
        {children}
      </span>
    );
  }
);

Badge.displayName = 'Badge';
