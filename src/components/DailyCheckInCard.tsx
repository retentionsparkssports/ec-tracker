import React from 'react';
import { CheckCircle2, Clock, LogIn } from 'lucide-react';
import { DailyCheckIn } from '../types/ec';
import { formatTimeWib } from '../utils/dateUtils';

interface DailyCheckInCardProps {
  checkIn: DailyCheckIn | null;
  onCheckIn: () => void;
}

export const DailyCheckInCard: React.FC<DailyCheckInCardProps> = ({
  checkIn,
  onCheckIn,
}) => {
  const isCheckedIn = Boolean(checkIn);

  return (
    <section
      aria-label="Daily Check-in"
      className="rounded-2xl bg-[#0F2544] text-white p-5 shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-300">Daily Check-in</p>
          <div className="mt-1.5 flex items-center gap-2">
            {isCheckedIn ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-xs font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sudah Check-in</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-400/20 text-amber-300 border border-amber-400/30 text-xs font-semibold">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Belum Check-in</span>
              </span>
            )}
          </div>
        </div>

        <div className="text-right">
          <p className="text-[11px] text-slate-300">Waktu Check-in</p>
          <p className="mt-0.5 text-sm font-semibold font-mono tabular-nums text-white">
            {checkIn ? formatTimeWib(checkIn.checkedInAt) : '--:-- WIB'}
          </p>
        </div>
      </div>

      <div className="mt-4 pt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-xs text-slate-300 leading-relaxed">
          {isCheckedIn
            ? 'Kehadiran hari ini sudah tercatat. Anda dapat memantau target dan jadwal trial.'
            : 'Lakukan check-in satu kali di awal hari sebelum memulai aktivitas follow-up.'}
        </p>

        <button
          type="button"
          onClick={onCheckIn}
          disabled={isCheckedIn}
          className={`min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap shrink-0 flex items-center justify-center gap-2 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
            isCheckedIn
              ? 'bg-white/10 text-slate-300 cursor-not-allowed'
              : 'bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-[#0F2544] shadow-xs'
          }`}
        >
          {isCheckedIn ? (
            <>
              <CheckCircle2 className="w-4 h-4 text-emerald-300" aria-hidden="true" />
              <span>Sudah Check-in</span>
            </>
          ) : (
            <>
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>Check-in</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
};
