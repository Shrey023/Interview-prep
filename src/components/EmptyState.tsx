import React from 'react';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  suggestions?: string[];
  action?: React.ReactNode;
}

export function EmptyState({
  icon,
  title,
  description,
  suggestions,
  action,
}: EmptyStateProps) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/50 px-6 py-10 text-center max-w-2xl mx-auto">
      {icon && (
        <div className="mx-auto mb-3.5 w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center">
          {icon}
        </div>
      )}
      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
        {title}
      </h3>
      <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
        {description}
      </p>

      {suggestions && suggestions.length > 0 && (
        <div className="mt-5 text-left max-w-md mx-auto rounded-lg bg-slate-50 dark:bg-slate-800/50 px-4 py-3 border border-slate-200/70 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Good first items to add:
          </p>
          <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400 list-disc pl-4">
            {suggestions.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}
