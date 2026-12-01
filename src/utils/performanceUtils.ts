import { APP_CONFIG } from '../config/appConfig';
import {
  BOOKING_STATUSES,
  DailyKpiMetric,
  DailyPerformanceSummary,
  KpiTone,
  LeadActivityRecord,
} from '../types/ec';
import { extractJakartaDate, getTodayDateString } from './dateUtils';
import { resolveLeadIdentityKey } from './leadIdentityUtils';

const BOOKING_STATUS_SET = new Set<string>(BOOKING_STATUSES);

export function isNonEmptyStatus(status: string | null | undefined): boolean {
  return typeof status === 'string' && status.trim().length > 0;
}

export function isValidBookingStatus(status: string | null | undefined): boolean {
  if (typeof status !== 'string') return false;
  return BOOKING_STATUS_SET.has(status.trim());
}

/**
 * Daily Leads Calculation:
 * - Source date field: FTS
 * - Include all records with a non-empty Status value
 * - Filter by EC identity
 * - Filter by target calendar date in Asia/Jakarta timezone
 * - Deduplicate by unique lead identity per EC per day
 */
export function calculateDailyLeadsCount(
  records: LeadActivityRecord[],
  ecId: string,
  targetDateStr: string = getTodayDateString()
): number {
  const uniqueIdentities = new Set<string>();

  for (const record of records) {
    if (record.ecId !== ecId) continue;
    if (!isNonEmptyStatus(record.Status)) continue;

    const ftsDate = extractJakartaDate(record.FTS);
    if (ftsDate !== targetDateStr) continue;

    uniqueIdentities.add(resolveLeadIdentityKey(record));
  }

  return uniqueIdentities.size;
}

/**
 * Daily Booking Calculation:
 * - Source date field: TimeStamp
 * - Include only records whose Status exactly matches one of the 4 booking statuses
 * - Filter by EC identity
 * - Filter by target calendar date in Asia/Jakarta timezone
 * - Deduplicate by unique lead identity per EC per day
 */
export function calculateDailyBookingCount(
  records: LeadActivityRecord[],
  ecId: string,
  targetDateStr: string = getTodayDateString()
): number {
  const uniqueIdentities = new Set<string>();

  for (const record of records) {
    if (record.ecId !== ecId) continue;
    if (!isValidBookingStatus(record.Status)) continue;

    const timestampDate = extractJakartaDate(record.TimeStamp);
    if (timestampDate !== targetDateStr) continue;

    uniqueIdentities.add(resolveLeadIdentityKey(record));
  }

  return uniqueIdentities.size;
}

function resolveKpiTone(percentage: number, isTargetReached: boolean): KpiTone {
  if (isTargetReached) return 'green';
  if (percentage >= 50) return 'yellow';
  return 'red';
}

export function buildDailyKpiMetric(
  label: string,
  current: number,
  target: number
): DailyKpiMetric {
  const rawPercentage = target > 0 ? Math.round((current / target) * 100) : 0;
  const isTargetReached = current >= target;

  return {
    label,
    current,
    target,
    percentage: rawPercentage,
    barWidthPercentage: Math.min(100, Math.max(0, rawPercentage)),
    isTargetReached,
    tone: resolveKpiTone(rawPercentage, isTargetReached),
    statusLabel: isTargetReached ? 'Target Tercapai' : 'Belum Tercapai',
  };
}

export function calculateDailyPerformance(
  records: LeadActivityRecord[],
  ecId: string,
  targetDateStr: string = getTodayDateString()
): DailyPerformanceSummary {
  const leadsCount = calculateDailyLeadsCount(records, ecId, targetDateStr);
  const bookingsCount = calculateDailyBookingCount(records, ecId, targetDateStr);

  const leadsMetric = buildDailyKpiMetric(
    'Daily Leads',
    leadsCount,
    APP_CONFIG.dailyLeadsTarget
  );
  const bookingsMetric = buildDailyKpiMetric(
    'Daily Booking',
    bookingsCount,
    APP_CONFIG.dailyBookingsTarget
  );

  const remainingLeads = Math.max(0, APP_CONFIG.dailyLeadsTarget - leadsCount);
  const remainingBookings = Math.max(
    0,
    APP_CONFIG.dailyBookingsTarget - bookingsCount
  );
  const allTargetsReached =
    leadsMetric.isTargetReached && bookingsMetric.isTargetReached;

  let summaryText = '';
  if (allTargetsReached) {
    summaryText = 'Seluruh target leads dan booking hari ini telah tercapai.';
  } else if (remainingLeads > 0 && remainingBookings > 0) {
    summaryText = `Butuh ${remainingLeads} leads dan ${remainingBookings} booking lagi untuk mencapai target harian.`;
  } else if (remainingLeads > 0) {
    summaryText = `Target booking tercapai. Kurang ${remainingLeads} leads lagi untuk target penuh.`;
  } else {
    summaryText = `Target leads tercapai. Kurang ${remainingBookings} booking lagi untuk target penuh.`;
  }

  return {
    leads: leadsMetric,
    bookings: bookingsMetric,
    summaryText,
    allTargetsReached,
  };
}
