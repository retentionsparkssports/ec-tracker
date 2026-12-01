import { TrialCountdownInfo } from '../types/ec';

export const JAKARTA_TIMEZONE = 'Asia/Jakarta';
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function formatPartsInJakarta(date: Date): {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
} {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: JAKARTA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(date);
  const lookup = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((p) => p.type === type)?.value ?? '';

  return {
    year: lookup('year'),
    month: lookup('month'),
    day: lookup('day'),
    hour: lookup('hour'),
    minute: lookup('minute'),
  };
}

/**
 * Returns today's calendar date (YYYY-MM-DD) strictly in Asia/Jakarta timezone.
 */
export function getTodayDateString(now: Date = new Date()): string {
  const { year, month, day } = formatPartsInJakarta(now);
  return `${year}-${month}-${day}`;
}

/**
 * Safely extracts the calendar date (YYYY-MM-DD) in Asia/Jakarta timezone
 * from FTS / TimeStamp strings without relying on browser local timezone.
 *
 * Supported formats:
 * - Date-only: "2026-12-01" -> "2026-12-01"
 * - ISO with timezone (Z or +/-HH:MM): "2026-11-30T17:30:00Z" -> "2026-12-01"
 * - Naive datetime without offset (e.g. Sheets export "2026-12-01 00:15:00" or "2026-12-01T00:15:00"):
 *   interpreted explicitly as Asia/Jakarta (+07:00) so browser local TZ never shifts it.
 * - Indonesian/Slash date "DD/MM/YYYY" (optional time) -> converted safely to "YYYY-MM-DD".
 */
export function extractJakartaDate(rawValue: string | null | undefined): string | null {
  if (!rawValue) return null;
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  // 1. Date-only YYYY-MM-DD
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    return trimmed;
  }

  // 2. ISO / datetime string with explicit timezone (Z or +HH:MM / -HH:MM / +HHMM)
  const hasExplicitTz = /(Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  if (hasExplicitTz) {
    const normalizedIso = trimmed.includes('T')
      ? trimmed
      : trimmed.replace(' ', 'T');
    const parsed = new Date(normalizedIso);
    if (Number.isNaN(parsed.getTime())) return null;
    return getTodayDateString(parsed);
  }

  // 3. Naive ISO-like datetime without timezone ("YYYY-MM-DD HH:mm:ss" or "YYYY-MM-DDTHH:mm:ss")
  // Assume Asia/Jakarta (+07:00) so it never shifts based on browser timezone
  const naiveIsoMatch = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/.exec(
    trimmed
  );
  if (naiveIsoMatch) {
    const isoWithWib = `${naiveIsoMatch[1]}-${naiveIsoMatch[2]}-${naiveIsoMatch[3]}T${naiveIsoMatch[4]}:${naiveIsoMatch[5]}:${naiveIsoMatch[6] ?? '00'}+07:00`;
    const parsed = new Date(isoWithWib);
    if (Number.isNaN(parsed.getTime())) return null;
    return getTodayDateString(parsed);
  }

  // 4. Slash date DD/MM/YYYY (with optional HH:mm[:ss])
  const dmyMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(
    trimmed
  );
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3];
    const hour = (dmyMatch[4] ?? '00').padStart(2, '0');
    const min = dmyMatch[5] ?? '00';
    const sec = dmyMatch[6] ?? '00';
    const parsed = new Date(`${year}-${month}-${day}T${hour}:${min}:${sec}+07:00`);
    if (Number.isNaN(parsed.getTime())) return null;
    return getTodayDateString(parsed);
  }

  // 5. Fallback parse for any other valid date string
  const fallback = new Date(trimmed);
  if (Number.isNaN(fallback.getTime())) return null;
  return getTodayDateString(fallback);
}

export function addDaysToDateString(baseDateStr: string, offsetDays: number): string {
  const [year, month, day] = baseDateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day + offsetDays));
  const y = utcDate.getUTCFullYear();
  const m = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utcDate.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toUtcMidnightTimestamp(dateStr: string): number {
  const [year, month, day] = dateStr.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

function toDisplayDate(date: Date | string): Date {
  if (typeof date !== 'string') return date;
  const jakartaDate = extractJakartaDate(date) ?? date;
  const [year, month, day] = jakartaDate.split('-').map(Number);
  // Midday UTC corresponds to 19:00 WIB on the same calendar day
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
}

export function formatIndonesianFullDate(date: Date | string): string {
  const target = toDisplayDate(date);
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: JAKARTA_TIMEZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(target);
}

export function formatIndonesianShortDate(date: Date | string): string {
  const target = toDisplayDate(date);
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: JAKARTA_TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(target);
}

export function formatTimeWib(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '--:-- WIB';
  const { hour, minute } = formatPartsInJakarta(date);
  return `${hour}:${minute} WIB`;
}

export function getGreetingByHour(now: Date = new Date()): string {
  const { hour } = formatPartsInJakarta(now);
  const hourNum = Number(hour);
  if (hourNum >= 4 && hourNum < 11) return 'Selamat Pagi';
  if (hourNum >= 11 && hourNum < 15) return 'Selamat Siang';
  if (hourNum >= 15 && hourNum < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

export function calculateTrialCountdown(
  trialDateStr: string,
  referenceDateStr: string = getTodayDateString()
): TrialCountdownInfo {
  const trialMs = toUtcMidnightTimestamp(trialDateStr);
  const refMs = toUtcMidnightTimestamp(referenceDateStr);

  const daysDiff = Math.round((trialMs - refMs) / MS_PER_DAY);

  if (daysDiff >= 2) {
    return {
      daysDiff,
      label: `H-${daysDiff}`,
      tone: 'green',
      statusHint: 'Jadwal mendatang',
      isOverdue: false,
      isToday: false,
      isHMinusOne: false,
    };
  }

  if (daysDiff === 1) {
    return {
      daysDiff,
      label: 'H-1',
      tone: 'yellow',
      statusHint: 'Wajib follow-up',
      isOverdue: false,
      isToday: false,
      isHMinusOne: true,
    };
  }

  if (daysDiff === 0) {
    return {
      daysDiff,
      label: 'H',
      tone: 'red',
      statusHint: 'Trial hari ini',
      isOverdue: false,
      isToday: true,
      isHMinusOne: false,
    };
  }

  const overdueDays = Math.abs(daysDiff);
  return {
    daysDiff,
    label: `H+${overdueDays}`,
    tone: 'red',
    statusHint: 'Terlewat · Tindak lanjut',
    isOverdue: true,
    isToday: false,
    isHMinusOne: false,
  };
}
