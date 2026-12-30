import { AttendanceStatus, PaymentConversionStatus, TrialRecord } from '../types/ec';
import { daysBetween } from './dateUtils';
import { TODO_WINDOW } from './taskStatus';

export type TransactionFilter = 'Sudah' | 'Belum';
export type DateFilterMode = 'single' | 'range';

export interface ResultFilters {
  attendance: NonNullable<AttendanceStatus> | null;
  transaction: TransactionFilter | null;
  dateMode: DateFilterMode;
  /** Mode "single": tanggal tunggal. Mode "range": tanggal awal. Format YYYY-MM-DD (WIB). */
  dateFrom: string;
  /** Hanya dipakai pada mode "range": tanggal akhir. */
  dateTo: string;
}

export const EMPTY_RESULT_FILTERS: ResultFilters = {
  attendance: null,
  transaction: null,
  dateMode: 'single',
  dateFrom: '',
  dateTo: '',
};

/** Label tampilan; nilai internal tetap "Paid" / "Not Paid". */
export function getTransactionLabel(value: PaymentConversionStatus): string | null {
  if (value === 'Paid') return 'Sudah';
  if (value === 'Not Paid') return 'Belum';
  return null;
}

export function countActiveFilters(filters: ResultFilters): number {
  return (
    (filters.attendance ? 1 : 0) +
    (filters.transaction ? 1 : 0) +
    (filters.dateFrom || filters.dateTo ? 1 : 0)
  );
}

type FilterGroup = 'attendance' | 'transaction' | 'date';

function matchesDate(trialDate: string, filters: ResultFilters): boolean {
  const { dateMode, dateFrom, dateTo } = filters;
  if (dateMode === 'single') {
    return !dateFrom || trialDate === dateFrom;
  }
  if (!dateFrom && !dateTo) return true;
  // Rentang terbalik (awal > akhir) ditukar agar tetap bermakna.
  let start = dateFrom;
  let end = dateTo;
  if (start && end && start > end) [start, end] = [end, start];
  if (start && trialDate < start) return false;
  if (end && trialDate > end) return false;
  return true;
}

/** `skip` mengabaikan satu kelompok filter, untuk menghitung jumlah per opsi. */
export function applyResultFilters(
  records: TrialRecord[],
  filters: ResultFilters,
  query: string,
  skip?: FilterGroup
): TrialRecord[] {
  const search = query.trim().toLowerCase();
  return records.filter((record) => {
    if (search && !record.childName.toLowerCase().includes(search)) return false;
    if (skip !== 'attendance' && filters.attendance && record.attendance !== filters.attendance) {
      return false;
    }
    if (
      skip !== 'transaction' &&
      filters.transaction &&
      getTransactionLabel(record.paymentConversion) !== filters.transaction
    ) {
      return false;
    }
    if (skip !== 'date' && !matchesDate(record.trialDate, filters)) return false;
    return true;
  });
}

/** Tombol FU Setelah Trial: hanya Tidak Hadir, H+1 sampai H+13 (rentang TODO_WINDOW, tanggal WIB, inklusif). */
export function shouldShowFollowUp(
  record: Pick<TrialRecord, 'attendance' | 'trialDate'>,
  todayStr: string
): boolean {
  if (record.attendance !== 'Tidak Hadir') return false;
  const { from, to } = TODO_WINDOW.fu_after_trial;
  const daysUntil = daysBetween(todayStr, record.trialDate);
  return daysUntil <= from && daysUntil >= to;
}
