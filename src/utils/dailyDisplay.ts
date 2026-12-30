import { DailyKpiMetric, DailyPerformanceSummary } from '../types/ec';

/** Teks kekurangan target harian, dari angka target dan capaian yang dikirim backend. */
export function buildShortfallText(remainingLeads: number, remainingBookings: number): string {
  const suffix = 'lagi untuk mencapai target harian';
  if (remainingLeads > 0 && remainingBookings > 0) {
    return `Butuh ${remainingLeads} Leads dan ${remainingBookings} Booking ${suffix}`;
  }
  if (remainingLeads > 0) return `Butuh ${remainingLeads} Leads ${suffix}`;
  if (remainingBookings > 0) return `Butuh ${remainingBookings} Booking ${suffix}`;
  return '';
}

function remaining(metric: DailyKpiMetric): number {
  return Math.max(0, metric.target - metric.current);
}

/**
 * Label dan teks tampilan kartu harian. Angka (capaian, target, persen) tetap dari backend;
 * label dan kalimat kekurangan dibentuk di sini agar tidak bergantung teks backend.
 */
export function toDailyDisplay(summary: DailyPerformanceSummary): DailyPerformanceSummary {
  const leadsRemaining = remaining(summary.leads);
  const bookingsRemaining = remaining(summary.bookings);
  const allReached = leadsRemaining === 0 && bookingsRemaining === 0;

  return {
    ...summary,
    leads: { ...summary.leads, label: 'Leads Hari Ini' },
    bookings: { ...summary.bookings, label: 'Booking Hari Ini' },
    summaryText: allReached
      ? 'Seluruh target leads dan booking hari ini telah tercapai.'
      : buildShortfallText(leadsRemaining, bookingsRemaining),
    allTargetsReached: allReached,
  };
}
