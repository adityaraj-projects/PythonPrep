import React from 'react';
import { clsx } from 'clsx';

interface ProgressBarProps {
  value: number; // 0–100
  className?: string;
  size?: 'sm' | 'md';
  color?: 'indigo' | 'emerald' | 'amber';
  showLabel?: boolean;
}

const colorClasses: Record<string, string> = {
  indigo: 'bg-indigo-600',
  emerald: 'bg-emerald-700',
  amber: 'bg-amber-700',
};

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  className,
  size = 'sm',
  color = 'indigo',
  showLabel = false,
}) => {
  const clamped = Math.min(100, Math.max(0, value));

  return (
    <div className={clsx('flex items-center gap-2', className)}>
      <div
        className={clsx(
          'flex-1 bg-slate-100 rounded-full overflow-hidden',
          size === 'sm' ? 'h-1.5' : 'h-2.5'
        )}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        aria-label={showLabel ? 'Course completion' : 'Progress'}
      >
        <div
          className={clsx('h-full rounded-full transition-all duration-500', colorClasses[color])}
          style={{ width: `${clamped}%` }}
        />
      </div>
      {showLabel && (
        <span className="text-xs font-medium text-slate-500 w-9 text-right">{clamped}%</span>
      )}
    </div>
  );
};

