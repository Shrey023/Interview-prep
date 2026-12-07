import React from 'react';

export interface ProgressBarProps {
  value: number;
  max: number;
  label?: string;
  barColorClass?: string;
  showCount?: boolean;
  highlightNote?: string;
}

export function ProgressBar({
  value,
  max,
  label,
  barColorClass = 'bg-blue-600',
  showCount = true,
  highlightNote,
}: ProgressBarProps) {
  const safeMax = Math.max(max, 1);
  const pct = Math.min(100, Math.round((value / safeMax) * 100));

  return (
    <div className="space-y-1.5">
      {(label || showCount) && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            {label && (
              <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                {label}
              </span>
            )}
            {highlightNote && (
              <span className="text-amber-700 dark:text-amber-400 shrink-0">
                · {highlightNote}
              </span>
            )}
          </div>
          {showCount && (
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
              {value}/{max} ({pct}%)
            </span>
          )}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
        className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
      >
        <div
          className={`h-full rounded-full transition-all duration-200 ${barColorClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
