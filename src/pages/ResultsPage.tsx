import React, { useMemo, useState } from 'react';
import { ClipboardList, Search, X } from 'lucide-react';
import { FilterBar, FilterItem } from '../components/FilterBar';
import { ResultCard } from '../components/ResultCard';
import { getCompletedTrials } from '../services/ecDataService';
import { ResultFilterOption, TrialRecord } from '../types/ec';

interface ResultsPageProps {
  trials: TrialRecord[];
}

export const ResultsPage: React.FC<ResultsPageProps> = ({ trials }) => {
  const [activeFilter, setActiveFilter] = useState<ResultFilterOption>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const sortedRecords = useMemo(() => {
    return getCompletedTrials(trials).sort((a, b) =>
      b.trialDate.localeCompare(a.trialDate)
    );
  }, [trials]);

  const counts = useMemo(() => {
    return {
      all: sortedRecords.length,
      'belum-trial': sortedRecords.filter((t) => t.trialStatus === 'Belum Trial').length,
      'sudah-trial': sortedRecords.filter((t) => t.trialStatus === 'Sudah Trial').length,
      paid: sortedRecords.filter((t) => t.paymentConversion === 'Paid').length,
      'not-paid': sortedRecords.filter((t) => t.paymentConversion === 'Not Paid').length,
      hadir: sortedRecords.filter((t) => t.attendance === 'Hadir').length,
      'tidak-hadir': sortedRecords.filter((t) => t.attendance === 'Tidak Hadir').length,
    };
  }, [sortedRecords]);

  const filterItems: FilterItem<ResultFilterOption>[] = [
    { value: 'all', label: 'All', count: counts.all },
    { value: 'belum-trial', label: 'Belum Trial', count: counts['belum-trial'] },
    { value: 'sudah-trial', label: 'Sudah Trial', count: counts['sudah-trial'] },
    { value: 'paid', label: 'Paid', count: counts.paid },
    { value: 'not-paid', label: 'Not Paid', count: counts['not-paid'] },
    { value: 'hadir', label: 'Hadir', count: counts.hadir },
    { value: 'tidak-hadir', label: 'Tidak Hadir', count: counts['tidak-hadir'] },
  ];

  const filteredRecords = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return sortedRecords.filter((record) => {
      if (query && !record.childName.toLowerCase().includes(query)) {
        return false;
      }

      switch (activeFilter) {
        case 'belum-trial':
          return record.trialStatus === 'Belum Trial';
        case 'sudah-trial':
          return record.trialStatus === 'Sudah Trial';
        case 'paid':
          return record.paymentConversion === 'Paid';
        case 'not-paid':
          return record.paymentConversion === 'Not Paid';
        case 'hadir':
          return record.attendance === 'Hadir';
        case 'tidak-hadir':
          return record.attendance === 'Tidak Hadir';
        case 'all':
        default:
          return true;
      }
    });
  }, [sortedRecords, activeFilter, searchQuery]);

  return (
    <div className="space-y-4">
      <header className="pt-1">
        <h1 className="text-xl font-bold text-[#0F2544] tracking-tight">
          Trial Results
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Monitor kehadiran trial dan status konversi pembayaran.
        </p>
      </header>

      <div className="relative">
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

      <FilterBar
        items={filterItems}
        activeValue={activeFilter}
        onChange={setActiveFilter}
        ariaLabel="Filter hasil trial"
      />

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
            <ResultCard key={record.id} record={record} />
          ))}
        </div>
      )}
    </div>
  );
};
