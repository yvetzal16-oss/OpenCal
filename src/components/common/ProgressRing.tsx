import React from 'react';
import { useI18n } from '../../core/i18n';

interface ProgressRingProps {
  progress: number; // 0 to 1 (can exceed 1; capped visually)
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  children?: React.ReactNode;
}

export const ProgressRing: React.FC<ProgressRingProps> = ({
  progress,
  size = 84,
  strokeWidth = 7,
  color = 'currentColor',
  trackColor = 'rgba(107, 107, 118, 0.14)',
  children,
}) => {
  const clamped = Math.max(0, Math.min(1, progress));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped);

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-all duration-500 ease-out"
        />
      </svg>
      {children && (
        <div className="absolute inset-0 flex items-center justify-center">{children}</div>
      )}
    </div>
  );
};

export const HealthScoreBar: React.FC<{ score: number; reason?: string }> = ({ score, reason }) => {
  const pct = Math.max(0, Math.min(100, (score / 10) * 100));
  const barColor =
    score >= 7 ? 'bg-[#2ECC71]' : score >= 5 ? 'bg-[#E89B48]' : 'bg-[#E85D5D]';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold text-[#131014] dark:text-[#F5F5F7]">Health Score</span>
        <span className="font-bold tabular-nums text-[#131014] dark:text-[#F5F5F7]">
          {score}/10
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {reason && <p className="text-xs text-[#6B6B76] dark:text-zinc-400">{reason}</p>}
    </div>
  );
};

export const BmiScaleBar: React.FC<{ bmi: number }> = ({ bmi }) => {
  const { tr } = useI18n();
  // Visual range from BMI 15 to 36
  const clamped = Math.max(15, Math.min(36, bmi));
  const pct = ((clamped - 15) / (36 - 15)) * 100;

  return (
    <div className="space-y-2">
      <div className="relative h-3 w-full rounded-full overflow-visible flex gap-0.5">
        <div className="h-full rounded-l-full bg-[#4A90E2]" style={{ width: '16.6%' }} />
        <div className="h-full bg-[#2ECC71]" style={{ width: '31%' }} />
        <div className="h-full bg-[#E89B48]" style={{ width: '23.8%' }} />
        <div className="h-full rounded-r-full bg-[#E85D5D]" style={{ width: '28.6%' }} />
        <div
          className="absolute -top-1 h-5 w-1.5 -translate-x-1/2 rounded-full bg-[#131014] dark:bg-white ring-2 ring-white dark:ring-[#16161A] transition-all duration-500"
          style={{ left: `${pct}%` }}
        />
      </div>
      <div className="grid grid-cols-4 gap-1 text-[10px] sm:text-[11px] text-[#6B6B76] dark:text-zinc-400">
        <span className="text-left">{tr('Bajo (<18.5)', 'Low (<18.5)')}</span>
        <span className="text-center">{tr('Saludable (18.5–24.9)', 'Healthy (18.5–24.9)')}</span>
        <span className="text-center">{tr('Sobrepeso (25–29.9)', 'Overweight (25–29.9)')}</span>
        <span className="text-right">{tr('Obesidad (30+)', 'Obese (30+)')}</span>
      </div>
    </div>
  );
};
