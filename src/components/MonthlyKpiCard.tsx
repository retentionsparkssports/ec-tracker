import React from 'react';
import { KpiTone, MonthlyKpiMetric } from '../types/ec';
import { StatusBadge } from './StatusBadge';

interface MonthlyKpiCardProps {
  metric: MonthlyKpiMetric;
}

const PROGRESS_BAR_COLORS: Record<KpiTone, string> = {
  red: 'bg-rose-500',
  yellow: 'bg-amber-400',
  green: 'bg-emerald-500',
};

export const MonthlyKpiCard: React.FC<MonthlyKpiCardProps> = ({ metric }) => {
  // Blok atas mengikuti target sampai hari ini (juga badge status); blok bawah mengikuti
  // target bulan penuh. Target dihitung backend, kartu hanya menampilkan.
  const remainingToDate = Math.max(0, metric.targetToDate - metric.current);
  const isToDateReached = metric.current >= metric.targetToDate;
  const fullMonthBarWidth =
    metric.targetFullMonth > 0
      ? Math.min(100, Math.max(0, Math.round((metric.current / metric.targetFullMonth) * 100)))
      : 0;

  return (
    <div className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-2xs flex flex-col justify-between">
      <h3 className="text-xs font-semibold text-slate-500">{metric.label}</h3>

      <div className="mt-2.5">
        <p className="text-2xl text-[#0F2544] tabular-nums">
          <strong className="font-bold">
            {metric.current}/{metric.targetToDate}
          </strong>
        </p>
        <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
          {isToDateReached ? (
            <>
              Target <strong className="font-bold">per hari ini</strong> sudah tercapai
            </>
          ) : (
            <>
              kurang {remainingToDate} yang harus dicapai{' '}
              <strong className="font-bold">per hari ini</strong>
            </>
          )}
        </p>
      </div>

      <div className="mt-3 pt-3 border-t border-slate-100">
        <p className="text-sm font-medium text-slate-600 tabular-nums">
          {metric.current}/{metric.targetFullMonth}
        </p>
        <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
          tercapai dari target bulanan
        </p>
        <div
          className="mt-2 w-full h-2 rounded-full bg-slate-100 overflow-hidden"
          role="progressbar"
          aria-valuenow={metric.current}
          aria-valuemin={0}
          aria-valuemax={metric.targetFullMonth}
          aria-label={`${metric.label}: ${metric.current} dari ${metric.targetFullMonth} target bulanan`}
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${PROGRESS_BAR_COLORS[metric.tone]}`}
            style={{ width: `${fullMonthBarWidth}%` }}
          />
        </div>
      </div>

      <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
        <StatusBadge
          label={isToDateReached ? 'Target Tercapai' : 'Belum Tercapai'}
          tone={metric.tone}
          icon={isToDateReached ? 'check' : 'alert'}
        />
      </div>
    </div>
  );
};
