import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
  interactive?: boolean;
}

const PADDING_MAP = {
  none: '',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
};

export function Card({
  padding = 'md',
  interactive = false,
  className = '',
  children,
  ...rest
}: CardProps) {
  return (
    <div
      className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 ${PADDING_MAP[padding]} ${
        interactive
          ? 'transition-colors duration-150 hover:border-slate-300 dark:hover:border-slate-700 cursor-pointer'
          : ''
      } ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
