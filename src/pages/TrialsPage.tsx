import React, { useMemo, useState } from 'react';
import { CalendarX2 } from 'lucide-react';
import { FilterBar, FilterItem } from '../components/FilterBar';
import { TrialCard } from '../components/TrialCard';
import { sortUpcomingTrials } from '../services/ecDataService';
import { resolveTrialStableId } from '../services/followUpStorageService';
import {
  FollowUpLog,
  TrialFilterOption,
  TrialRecord,
} from '../types/ec';
import {
  calculateTrialCountdown,
  getTodayDateString,
} from '../utils/dateUtils';

interface TrialsPageProps {
  trials: TrialRecord[];
  followUpLogs: FollowUpLog[];
  ecId: string;
  onFollowUpClick: (trialId: string) => void;
  onUndoFollowUp: (trialId: string) => void;
}

export const TrialsPage: React.FC<TrialsPageProps> = ({
  trials,
  followUpLogs,
  ecId,
  onFollowUpClick,
  onUndoFollowUp,
}) => {
  const [activeFilter, setActiveFilter] = useState<TrialFilterOption>('all');
  const todayStr = getTodayDateString();

  const followUpMap = useMemo(() => {
    const map = new Map<string, FollowUpLog>();
    for (const log of followUpLogs) {
      if (log.ecId === ecId) {
        map.set(log.trialId, log);
      }
    }
    return map;
  }, [followUpLogs, ecId]);

  const sortedTrials = useMemo(
    () => sortUpcomingTrials(trials, todayStr),
    [trials, todayStr]
  );

  const filterCounts = useMemo(() => {
    let hMinusOne = 0;
    let today = 0;
    let overdue = 0;
    let followUpPending = 0;
    let followUpDone = 0;

    for (const trial of sortedTrials) {
      const countdown = calculateTrialCountdown(trial.trialDate, todayStr);
      const hasFollowUp = followUpMap.has(resolveTrialStableId(trial));

      if (countdown.isHMinusOne) hMinusOne += 1;
      if (countdown.isToday) today += 1;
      if (countdown.isOverdue) overdue += 1;
      if (hasFollowUp) followUpDone += 1;
      else followUpPending += 1;
    }

    return {
      all: sortedTrials.length,
      'h-1': hMinusOne,
      today,
      overdue,
      'followup-pending': followUpPending,
      'followup-done': followUpDone,
    };
  }, [sortedTrials, followUpMap, todayStr]);

  const filterItems: FilterItem<TrialFilterOption>[] = [
    { value: 'all', label: 'All', count: filterCounts.all },
    { value: 'h-1', label: 'H-1', count: filterCounts['h-1'] },
    { value: 'today', label: 'Today', count: filterCounts.today },
    { value: 'overdue', label: 'Overdue', count: filterCounts.overdue },
    {
      value: 'followup-pending',
      label: 'Follow-up Pending',
      count: filterCounts['followup-pending'],
    },
    {
      value: 'followup-done',
      label: 'Follow-up Done',
      count: filterCounts['followup-done'],
    },
  ];

  const filteredTrials = useMemo(() => {
    return sortedTrials.filter((trial) => {
      const countdown = calculateTrialCountdown(trial.trialDate, todayStr);
      const isDone = followUpMap.has(resolveTrialStableId(trial));

      switch (activeFilter) {
        case 'h-1':
          return countdown.isHMinusOne;
        case 'today':
          return countdown.isToday;
        case 'overdue':
          return countdown.isOverdue;
        case 'followup-pending':
          return !isDone;
        case 'followup-done':
          return isDone;
        case 'all':
        default:
          return true;
      }
    });
  }, [sortedTrials, activeFilter, followUpMap, todayStr]);

  return (
    <div className="space-y-4">
      <header className="pt-1">
        <h1 className="text-xl font-bold text-[#0F2544] tracking-tight">
          Upcoming Trials
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Jadwal H dan H-1 diprioritaskan di bagian atas daftar.
        </p>
      </header>

      <FilterBar
        items={filterItems}
        activeValue={activeFilter}
        onChange={setActiveFilter}
        ariaLabel="Filter jadwal trial"
      />

      {filteredTrials.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200/80 p-8 text-center">
          <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <CalendarX2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="mt-3 text-sm font-semibold text-[#0F2544]">
            Tidak ada jadwal pada filter ini
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Pilih filter lain untuk melihat daftar anak yang dijadwalkan trial.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTrials.map((trial) => {
            const stableId = resolveTrialStableId(trial);
            return (
              <TrialCard
                key={stableId}
                trial={trial}
                followUpLog={followUpMap.get(stableId) ?? null}
                referenceDateStr={todayStr}
                onFollowUpClick={onFollowUpClick}
                onUndoFollowUp={onUndoFollowUp}
              />
            );
          })}
        </div>
      )}

      <p className="text-[11px] text-slate-400 text-center pt-1 pb-2 leading-relaxed">
        Status &ldquo;WA Dibuka&rdquo; menandakan tautan WhatsApp telah diklik, bukan bukti pesan terkirim.
      </p>
    </div>
  );
};
