
import React from 'react';
import { ChevronRight, UserRound } from 'lucide-react';
import { DailyCheckInCard } from '../components/DailyCheckInCard';
import { KpiCard } from '../components/KpiCard';
import { MonthlyKpiCard } from '../components/MonthlyKpiCard';
import {
  DailyCheckIn,
  DailyPerformanceSummary,
  EcProfile,
  MonthlyPerformanceSummary,
  NavTab,
} from '../types/ec';
import { TaskSummary, formatTaskSummary } from '../utils/taskStatus';
import {
  formatIndonesianFullDate,
  getGreetingByHour,
} from '../utils/dateUtils';

export interface MonthlyPerformanceState {
  data: MonthlyPerformanceSummary | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
}

interface HomePageProps {
  profile: EcProfile;
  checkIn: DailyCheckIn | null;
  performance: DailyPerformanceSummary;
  monthly: MonthlyPerformanceState;
  taskSummary: TaskSummary | null; // null: belum dimuat atau gagal dimuat
  onCheckIn: () => void;
  onOpenProfile: () => void;
  onNavigateTab: (tab: NavTab) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  profile,
  checkIn,
  performance,
  monthly,
  taskSummary,
  onCheckIn,
  onOpenProfile,
  onNavigateTab,
}) => {
  const now = new Date();
  const greeting = getGreetingByHour(now);
  const formattedDate = formatIndonesianFullDate(now);

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-3 pt-1">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 tabular-nums">
            {formattedDate}
          </p>

          <h1 className="text-xl font-bold text-[#0F2544] tracking-tight truncate mt-0.5">
            {greeting}, {profile.name}
          </h1>

          <p className="text-xs text-slate-500 mt-0.5 truncate">
            <span className="font-medium text-slate-700">
              @{profile.username}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenProfile}
          aria-label={`Buka profil ${profile.name}`}
          className="min-h-[44px] min-w-[44px] w-11 h-11 rounded-2xl bg-[#0F2544] text-amber-400 flex items-center justify-center shrink-0 shadow-xs hover:bg-[#17345E] active:scale-[0.97] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          <UserRound className="w-5 h-5" aria-hidden="true" />
        </button>
      </header>

      <DailyCheckInCard checkIn={checkIn} onCheckIn={onCheckIn} />

      <section aria-labelledby="daily-performance-heading">
        <div className="flex items-center justify-between mb-3">
          <h2
            id="daily-performance-heading"
            className="text-sm font-bold text-[#0F2544]"
          >
            Daily Performance
          </h2>

          <span className="text-xs font-medium text-slate-500">
            Target Harian
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <KpiCard metric={performance.leads} />
          <KpiCard metric={performance.bookings} />
        </div>

        <div className="mt-3 rounded-xl bg-white border border-slate-200/80 px-4 py-3">
          <p className="text-xs text-slate-700 leading-relaxed">
            <span className="font-semibold text-[#0F2544]">
              Ringkasan:{' '}
            </span>
            {performance.summaryText}
          </p>
        </div>
      </section>

      <section aria-labelledby="monthly-performance-heading">
        <div className="flex items-center justify-between mb-3">
          <h2
            id="monthly-performance-heading"
            className="text-sm font-bold text-[#0F2544]"
          >
            Monthly Performance
          </h2>

          <span className="text-xs font-medium text-slate-500">
            Target Bulanan
          </span>
        </div>

        {monthly.data ? (
          <div className="grid grid-cols-2 gap-3">
            <MonthlyKpiCard metric={monthly.data.leads} />
            <MonthlyKpiCard metric={monthly.data.bookings} />
          </div>
        ) : monthly.error ? (
          <div className="rounded-2xl bg-white border border-rose-200 p-4 text-center">
            <p className="text-sm font-semibold text-[#0F2544]">
              Gagal memuat Monthly Performance
            </p>
            <p className="text-xs text-slate-500 mt-1">{monthly.error}</p>
            <button
              type="button"
              onClick={monthly.onRetry}
              className="mt-3 min-h-[44px] px-4 rounded-xl bg-[#0F2544] text-white text-xs font-semibold"
            >
              Coba lagi
            </button>
          </div>
        ) : (
          <div className="rounded-2xl bg-white border border-slate-200/80 p-4 text-center">
            <p className="text-xs text-slate-500">
              {monthly.isLoading ? 'Memuat Monthly Performance...' : ' '}
            </p>
          </div>
        )}

        <p className="mt-3 text-[11px] text-slate-500 leading-relaxed">
          Target bulanan memakai asumsi 6 hari kerja per pekan.
        </p>
      </section>

      <section aria-label="Pintasan Tugas">
        <button
          type="button"
          onClick={() => onNavigateTab('tasks')}
          className="w-full min-h-[56px] rounded-2xl bg-white border border-slate-200/80 px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:border-slate-300 active:scale-[0.99] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2544]"
        >
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#0F2544]">
              Tugas Hari Ini
            </p>

            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {!taskSummary
                ? 'Buka untuk melihat daftar tugas'
                : taskSummary.taskCount > 0
                  ? formatTaskSummary(taskSummary)
                  : 'Semua tugas hari ini sudah selesai'}
            </p>
          </div>

          <ChevronRight
            className="w-5 h-5 text-slate-400 shrink-0"
            aria-hidden="true"
          />
        </button>
      </section>
    </div>
  );
};
