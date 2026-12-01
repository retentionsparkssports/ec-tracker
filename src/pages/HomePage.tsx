import React from 'react';
import { ChevronRight } from 'lucide-react';
import { DailyCheckInCard } from '../components/DailyCheckInCard';
import { KpiCard } from '../components/KpiCard';
import {
  DailyCheckIn,
  DailyPerformanceSummary,
  EcProfile,
  NavTab,
} from '../types/ec';
import {
  formatIndonesianFullDate,
  getGreetingByHour,
} from '../utils/dateUtils';

interface HomePageProps {
  profile: EcProfile;
  checkIn: DailyCheckIn | null;
  performance: DailyPerformanceSummary;
  urgentTrialsCount: number;
  onCheckIn: () => void;
  onOpenProfile: () => void;
  onNavigateTab: (tab: NavTab) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  profile,
  checkIn,
  performance,
  urgentTrialsCount,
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
            <span className="font-mono font-semibold text-slate-700">{profile.code}</span>
            <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
            <span>{profile.primaryCenter}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenProfile}
          aria-label={`Buka profil ${profile.name}`}
          className="min-h-[44px] min-w-[44px] w-11 h-11 rounded-2xl bg-[#0F2544] text-amber-400 font-bold text-sm flex items-center justify-center shrink-0 shadow-xs hover:bg-[#17345E] active:scale-[0.97] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          {profile.avatarInitials}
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
            <span className="font-semibold text-[#0F2544]">Ringkasan: </span>
            {performance.summaryText}
          </p>
        </div>
      </section>

      <section aria-label="Pintasan Jadwal Trial">
        <button
          type="button"
          onClick={() => onNavigateTab('trials')}
          className="w-full min-h-[56px] rounded-2xl bg-white border border-slate-200/80 px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:border-slate-300 active:scale-[0.99] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2544]"
        >
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#0F2544]">
              Jadwal Trial & Follow-up
            </p>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {urgentTrialsCount > 0
                ? `${urgentTrialsCount} jadwal H / H-1 / Overdue perlu perhatian`
                : 'Semua jadwal prioritas sudah terpantau'}
            </p>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
        </button>
      </section>
    </div>
  );
};
