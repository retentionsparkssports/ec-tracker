import React, { useMemo, useState } from 'react';
import { ClipboardList, Search, SlidersHorizontal, X } from 'lucide-react';
import { ResultCard } from '../components/ResultCard';
import { getCompletedTrials } from '../services/ecDataService';
import { TaskClick, TaskClickType, TrialRecord } from '../types/ec';
import {
  EMPTY_RESULT_FILTERS,
  ResultFilters,
  TransactionFilter,
  applyResultFilters,
  countActiveFilters,
} from '../utils/resultFilters';

interface ResultsPageProps {
  trials: TrialRecord[];
  todayStr: string;
  /** Klik FU Setelah Trial yang masih berlaku, dengan kunci id booking. */
  followUpClicks: ReadonlyMap<string, TaskClick>;
  onTaskClick: (trialId: string, taskType: TaskClickType) => void;
  onUndoTaskClick: (trialId: string, taskType: TaskClickType) => void;
}

const ATTENDANCE_OPTIONS = ['Menunggu Trial', 'Hadir', 'Tidak Hadir'] as const;
const TRANSACTION_OPTIONS: TransactionFilter[] = ['Sudah', 'Belum'];

function OptionButton({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2544] ${
        active
          ? 'bg-[#0F2544] text-white border-[#0F2544]'
          : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
      }`}
    >
      <span>{label}</span>
      <span
        className={`tabular-nums text-[11px] px-1.5 py-0.5 rounded-md ${
          active ? 'bg-amber-400 text-[#0F2544] font-bold' : 'bg-slate-100 text-slate-600'
        }`}
      >
        {count}
      </span>
    </button>
  );
}

export const ResultsPage: React.FC<ResultsPageProps> = ({
  trials,
  todayStr,
  followUpClicks,
  onTaskClick,
  onUndoTaskClick,
}) => {
  const [filters, setFilters] = useState<ResultFilters>(EMPTY_RESULT_FILTERS);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const sortedRecords = useMemo(() => {
    return getCompletedTrials(trials, todayStr).sort((a, b) =>
      b.trialDate.localeCompare(a.trialDate)
    );
  }, [trials, todayStr]);

  const filteredRecords = useMemo(
    () => applyResultFilters(sortedRecords, filters, searchQuery),
    [sortedRecords, filters, searchQuery]
  );

  // Jumlah per opsi: hasil pencarian + kelompok filter lain (kelompok sendiri diabaikan).
  const attendanceCounts = useMemo(() => {
    const base = applyResultFilters(sortedRecords, filters, searchQuery, 'attendance');
    return Object.fromEntries(
      ATTENDANCE_OPTIONS.map((option) => [
        option,
        base.filter((record) => record.attendance === option).length,
      ])
    ) as Record<(typeof ATTENDANCE_OPTIONS)[number], number>;
  }, [sortedRecords, filters, searchQuery]);

  const transactionCounts = useMemo(() => {
    const base = applyResultFilters(sortedRecords, filters, searchQuery, 'transaction');
    return {
      Sudah: base.filter((record) => record.paymentConversion === 'Paid').length,
      Belum: base.filter((record) => record.paymentConversion === 'Not Paid').length,
    } as Record<TransactionFilter, number>;
  }, [sortedRecords, filters, searchQuery]);

  const activeCount = countActiveFilters(filters);
  const allCount = applyResultFilters(sortedRecords, EMPTY_RESULT_FILTERS, searchQuery).length;

  return (
    <div className="space-y-4">
      <header className="pt-1">
        <h1 className="text-xl font-bold text-[#0F2544] tracking-tight">Hasil</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Monitor kehadiran trial dan status transaksi.
        </p>
      </header>

      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama anak..."
            aria-label="Cari nama anak"
            className="w-full min-h-[44px] pl-10 pr-11 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-[#0F2544] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F2544] focus:border-transparent"
          />
          {searchQuery.length > 0 && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Hapus pencarian"
              className="min-h-[44px] min-w-[44px] absolute right-0 top-1/2 -translate-y-1/2 flex items-center justify-center text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsPanelOpen((open) => !open)}
          aria-expanded={isPanelOpen}
          aria-controls="result-filter-panel"
          aria-label={activeCount > 0 ? `Filter, ${activeCount} aktif` : 'Filter'}
          className={`relative min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2544] ${
            isPanelOpen || activeCount > 0
              ? 'bg-[#0F2544] text-white border-[#0F2544]'
              : 'bg-white text-slate-600 border-slate-200'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
          {activeCount > 0 && (
            <span
              data-testid="filter-active-indicator"
              className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-[#0F2544] text-[10px] font-bold tabular-nums flex items-center justify-center"
            >
              {activeCount}
            </span>
          )}
        </button>
      </div>

      {isPanelOpen && (
        <section
          id="result-filter-panel"
          aria-label="Filter hasil trial"
          className="rounded-2xl bg-white border border-slate-200/80 p-4 space-y-4"
        >
          <OptionButton
            label="All"
            count={allCount}
            active={activeCount === 0}
            onClick={() => setFilters(EMPTY_RESULT_FILTERS)}
          />

          <div>
            <p className="text-[11px] font-semibold text-slate-500 mb-2">Kehadiran</p>
            <div className="flex flex-wrap gap-2">
              {ATTENDANCE_OPTIONS.map((option) => (
                <OptionButton
                  key={option}
                  label={option}
                  count={attendanceCounts[option]}
                  active={filters.attendance === option}
                  onClick={() =>
                    setFilters((f) => ({
                      ...f,
                      attendance: f.attendance === option ? null : option,
                    }))
                  }
                />
              ))}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-semibold text-slate-500 mb-2">Transaksi</p>
            <div className="flex flex-wrap gap-2">
              {TRANSACTION_OPTIONS.map((option) => (
                <OptionButton
                  key={option}
                  label={option}
                  count={transactionCounts[option]}
                  active={filters.transaction === option}
                  onClick={() =>
                    setFilters((f) => ({
                      ...f,
                      transaction: f.transaction === option ? null : option,
                    }))
                  }
                />
              ))}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-semibold text-slate-500 mb-2">Tanggal trial</p>
            <div className="flex gap-2 mb-2">
              {(['single', 'range'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={filters.dateMode === mode}
                  onClick={() => setFilters((f) => ({ ...f, dateMode: mode, dateTo: '' }))}
                  className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2544] ${
                    filters.dateMode === mode
                      ? 'bg-[#0F2544] text-white border-[#0F2544]'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {mode === 'single' ? 'Satu tanggal' : 'Rentang tanggal'}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                aria-label={filters.dateMode === 'single' ? 'Tanggal trial' : 'Tanggal awal'}
                value={filters.dateFrom}
                onChange={(e) => setFilters((f) => ({ ...f, dateFrom: e.target.value }))}
                className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm text-[#0F2544] bg-white"
              />
              {filters.dateMode === 'range' && (
                <>
                  <span className="text-xs text-slate-500">s/d</span>
                  <input
                    type="date"
                    aria-label="Tanggal akhir"
                    value={filters.dateTo}
                    onChange={(e) => setFilters((f) => ({ ...f, dateTo: e.target.value }))}
                    className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm text-[#0F2544] bg-white"
                  />
                </>
              )}
            </div>
          </div>
        </section>
      )}

      {filteredRecords.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200/80 p-8 text-center">
          <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <ClipboardList className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="mt-3 text-sm font-semibold text-[#0F2544]">
            Data hasil trial tidak ditemukan
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Coba ubah kata kunci pencarian atau pilih filter lainnya.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRecords.map((record) => (
            <ResultCard
              key={record.id}
              record={record}
              todayStr={todayStr}
              followUpClick={followUpClicks.get(record.id) ?? null}
              onTaskClick={onTaskClick}
              onUndoTaskClick={onUndoTaskClick}
            />
          ))}
        </div>
      )}
    </div>
  );
};
