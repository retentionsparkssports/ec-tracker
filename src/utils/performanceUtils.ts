import { APP_CONFIG } from '../config/appConfig';
import {
  DailyKpiMetric,
  DailyPerformanceSummary,
  KpiTone,
  LeadRecord,
  TrialRecord,
} from '../types/ec';
import { getTodayDateString } from './dateUtils';

export function calculateDailyLeadsCount(
  leads: LeadRecord[],
  ecId: string,
  dateStr: string = getTodayDateString()
): number {
  return leads.filter((lead) => lead.ecId === ecId && lead.createdDate === dateStr).length;
}

export function calculateDailyBookingCount(
  trials: TrialRecord[],
  ecId: string,
  dateStr: string = getTodayDateString()
): number {
  return trials.filter((trial) => trial.ecId === ecId && trial.bookingCreatedDate === dateStr).length;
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
  leads: LeadRecord[],
  trials: TrialRecord[],
  ecId: string,
  dateStr: string = getTodayDateString()
): DailyPerformanceSummary {
  const leadsCount = calculateDailyLeadsCount(leads, ecId, dateStr);
  const bookingsCount = calculateDailyBookingCount(trials, ecId, dateStr);

  const leadsMetric = buildDailyKpiMetric('Daily Leads', leadsCount, APP_CONFIG.dailyLeadsTarget);
  const bookingsMetric = buildDailyKpiMetric(
    'Daily Booking',
    bookingsCount,
    APP_CONFIG.dailyBookingsTarget
  );

  const remainingLeads = Math.max(0, APP_CONFIG.dailyLeadsTarget - leadsCount);
  const remainingBookings = Math.max(0, APP_CONFIG.dailyBookingsTarget - bookingsCount);
  const allTargetsReached = leadsMetric.isTargetReached && bookingsMetric.isTargetReached;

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
