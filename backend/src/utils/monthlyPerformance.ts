// Perhitungan KPI bulanan EC. Fungsi murni: tidak membaca jam perangkat,
// tidak bergantung zona waktu mesin, dan tidak menyentuh database.

/** Hari libur tetap tiap pekan (0 = Minggu ... 1 = Senin). Libur nasional tetap dihitung hari kerja. */
export const WEEKLY_DAY_OFF = 1;

export type KpiTone = "red" | "yellow" | "green";

export interface MonthlyKpiMetric {
  label: string;
  current: number;
  /** Target bulan penuh, mis. 405. */
  targetFullMonth: number;
  /** Target sampai hari ini, mis. 225. Warna dan persen mengikuti angka ini. */
  targetToDate: number;
  /** current / targetToDate, dibulatkan. */
  percentage: number;
  /** current / targetFullMonth, dibulatkan. */
  percentageOfFullMonth: number;
  barWidthPercentage: number;
  isTargetReached: boolean;
  tone: KpiTone;
  statusLabel: string;
}

export interface MonthParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

/** Tanggal kalender Asia/Jakarta (WIB, UTC+7, tanpa DST) dari satu instan waktu. */
export function getJakartaParts(now: Date): MonthParts {
  const shifted = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Hari kerja = bukan Senin. Hari dalam pekan dari tanggal kalender WIB (komponen y/m/d), tanpa jam perangkat. */
export function isWorkingDay(year: number, month: number, day: number): boolean {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay() !== WEEKLY_DAY_OFF;
}

/** Jumlah hari kerja dari tanggal 1 sampai `upToDay` (inklusif). */
export function countWorkingDays(year: number, month: number, upToDay: number): number {
  const last = Math.min(Math.max(upToDay, 0), getDaysInMonth(year, month));
  let count = 0;
  for (let day = 1; day <= last; day += 1) {
    if (isWorkingDay(year, month, day)) count += 1;
  }
  return count;
}

export interface MonthlyRange {
  /** "YYYY-MM" */
  monthKey: string;
  /** "YYYY-MM-01" */
  start: string;
  /** "YYYY-MM-01" bulan berikutnya (eksklusif) */
  nextStart: string;
  daysInMonth: number;
  workingDaysFullMonth: number;
  workingDaysToDate: number;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function getMonthlyRange(parts: MonthParts): MonthlyRange {
  const daysInMonth = getDaysInMonth(parts.year, parts.month);
  const nextYear = parts.month === 12 ? parts.year + 1 : parts.year;
  const nextMonth = parts.month === 12 ? 1 : parts.month + 1;
  const day = Math.min(Math.max(parts.day, 1), daysInMonth);

  return {
    monthKey: `${parts.year}-${pad(parts.month)}`,
    start: `${parts.year}-${pad(parts.month)}-01`,
    nextStart: `${nextYear}-${pad(nextMonth)}-01`,
    daysInMonth,
    workingDaysFullMonth: countWorkingDays(parts.year, parts.month, daysInMonth),
    workingDaysToDate: countWorkingDays(parts.year, parts.month, day),
  };
}

export function buildMonthlyMetric(
  label: string,
  current: number,
  dailyTarget: number,
  monthlyTarget: number,
  range: Pick<MonthlyRange, "workingDaysToDate">
): MonthlyKpiMetric {
  // Target bulan penuh = angka bulanan dari tabel; sampai hari ini = harian x hari kerja.
  const targetFullMonth = monthlyTarget;
  const targetToDate = range.workingDaysToDate * dailyTarget;

  const percentage =
    targetToDate > 0 ? Math.round((current / targetToDate) * 100) : 0;
  const percentageOfFullMonth =
    targetFullMonth > 0 ? Math.round((current / targetFullMonth) * 100) : 0;
  const isTargetReached = current >= targetToDate;

  // Aturan warna sama dengan harian: hijau >= target, kuning >= 50%, merah selain itu.
  let tone: KpiTone = "red";
  if (isTargetReached) {
    tone = "green";
  } else if (percentage >= 50) {
    tone = "yellow";
  }

  return {
    label,
    current,
    targetFullMonth,
    targetToDate,
    percentage,
    percentageOfFullMonth,
    barWidthPercentage: Math.min(100, Math.max(0, percentage)),
    isTargetReached,
    tone,
    statusLabel: isTargetReached ? "Target Tercapai" : "Belum Tercapai",
  };
}

export interface MonthlyVisitRow {
  Status: string | null;
  /** Tanggal FTS (WIB) "YYYY-MM-DD", atau null. */
  FTSDate: string | null;
  /** Tanggal TimeStamp (WIB) "YYYY-MM-DD", atau null. NBD tidak dipakai. */
  TimeStampDate: string | null;
}

/**
 * Leads bulanan: identitas unik di seluruh bulan (bukan jumlah hasil harian),
 * berdasarkan tanggal FTS. Booking bulanan: identitas unik dengan status booking,
 * berdasarkan tanggal TimeStamp. Aturan identitas sama dengan harian.
 */
export function countMonthlyUnique<T extends MonthlyVisitRow>(
  rows: T[],
  monthKey: string,
  identityKeyOf: (row: T) => string,
  bookingStatuses: ReadonlySet<string>
): { leads: number; bookings: number } {
  const leadKeys = new Set<string>();
  const bookingKeys = new Set<string>();
  const prefix = `${monthKey}-`;

  for (const row of rows) {
    const key = identityKeyOf(row);

    if (row.FTSDate && row.FTSDate.startsWith(prefix)) {
      leadKeys.add(key);
    }

    if (
      row.TimeStampDate &&
      row.TimeStampDate.startsWith(prefix) &&
      bookingStatuses.has((row.Status ?? "").trim())
    ) {
      bookingKeys.add(key);
    }
  }

  return { leads: leadKeys.size, bookings: bookingKeys.size };
}
