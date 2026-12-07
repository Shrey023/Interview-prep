import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';

export interface TimerProps {
  mode?: 'countdown' | 'stopwatch';
  initialSeconds?: number;
  onComplete?: () => void;
  autoStart?: boolean;
  label?: string;
}

export function Timer({
  mode = 'countdown',
  initialSeconds = 600,
  onComplete,
  autoStart = false,
  label,
}: TimerProps) {
  const [seconds, setSeconds] = useState(
    mode === 'countdown' ? initialSeconds : 0
  );
  const [running, setRunning] = useState(autoStart);
  const completedRef = useRef(false);

  useEffect(() => {
    setSeconds(mode === 'countdown' ? initialSeconds : 0);
    completedRef.current = false;
  }, [initialSeconds, mode]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSeconds((prev) => {
        if (mode === 'countdown') {
          if (prev <= 1) {
            setRunning(false);
            if (!completedRef.current) {
              completedRef.current = true;
              onComplete?.();
            }
            return 0;
          }
          return prev - 1;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, mode, onComplete]);

  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const handleReset = () => {
    setRunning(false);
    completedRef.current = false;
    setSeconds(mode === 'countdown' ? initialSeconds : 0);
  };

  return (
    <div className="inline-flex items-center gap-3 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      {label && (
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {label}
        </span>
      )}
      <span
        className={`font-mono text-sm font-semibold tabular-nums ${
          mode === 'countdown' && seconds <= 30 && seconds > 0
            ? 'text-red-600 dark:text-red-400'
            : 'text-slate-900 dark:text-slate-100'
        }`}
      >
        {formatted}
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => setRunning((r) => !r)}
          aria-label={running ? 'Pause timer' : 'Start timer'}
          className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={handleReset}
          aria-label="Reset timer"
          className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
