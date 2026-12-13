import type { ReactNode } from 'react';

interface NumProps {
  children: ReactNode;
  className?: string;
}

/**
 * BiDi-isolated numeric / DMS / coordinate / unit wrapper.
 * Ensures numbers, minus signs, DMS symbols, and trailing units always render
 * strictly left-to-right even inside Arabic `dir="rtl"` layouts.
 */
export function Num({ children, className = '' }: NumProps) {
  return (
    <span
      dir="ltr"
      style={{ unicodeBidi: 'isolate' }}
      className={`inline-block tabular-nums ${className}`}
    >
      {children}
    </span>
  );
}
