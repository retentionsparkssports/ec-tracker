import React from 'react';
import { DailyKpiMetric, KpiTone } from '../types/ec';
import { StatusBadge } from './StatusBadge';

interface KpiCardProps {
  metric: DailyKpiMetric;
}

const PROGRESS_BAR_COLORS: Record<KpiTone, string> = {
  red: 'bg-rose-500',
  yellow: 'bg-amber-400',
  green: 'bg-emerald-500',
};

export const KpiCard: React.FC<KpiCardProps> = ({ metric }) => {
  const badgeTone = metric.tone;
  const badgeIcon = metric.isTargetReached ? 'check' : 'clock';

  return (
    <div className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-2xs flex flex-col justify-between">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-xs font-semibold text-slate-500">{metric.label}</h3>
        <span className="text-xs font-bold font-mono tabular-nums text-[#0F2544]">
          {metric.percentage}%
        </span>
      </div>

      <div className="mt-2.5 flex items-baseline gap-1.5">
        <span className="text-2xl font-bold text-[#0F2544] tabular-nums">
          {metric.current}
        </span>
        <span className="text-sm font-medium text-slate-400 tabular-nums">
          / {metric.target}
        </span>
      </div>

      <div
        className="mt-3 w-full h-2 rounded-full bg-slate-100 overflow-hidden"
        role="progressbar"
        aria-valuenow={metric.current}
        aria-valuemin={0}
        aria-valuemax={metric.target}
        aria-label={`${metric.label}: ${metric.current} dari ${metric.target}`}
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${PROGRESS_BAR_COLORS[metric.tone]}`}
          style={{ width: `${metric.barWidthPercentage}%` }}
        />
      </div>

      <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
        <StatusBadge
          label={metric.statusLabel}
          tone={badgeTone}
          icon={badgeIcon}
        />
      </div>
    </div>
  );
};
