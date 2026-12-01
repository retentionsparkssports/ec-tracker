import { TrialCountdownInfo } from '../types/ec';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function getTodayDateString(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToDateString(baseDateStr: string, offsetDays: number): string {
  const [year, month, day] = baseDateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + offsetDays);
  return getTodayDateString(date);
}

export function parseLocalDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function formatIndonesianFullDate(date: Date | string): string {
  const target = typeof date === 'string' ? parseLocalDate(date) : date;
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(target);
}

export function formatIndonesianShortDate(date: Date | string): string {
  const target = typeof date === 'string' ? parseLocalDate(date) : date;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(target);
}

export function formatTimeWib(isoString: string): string {
  const date = new Date(isoString);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes} WIB`;
}

export function getGreetingByHour(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour >= 4 && hour < 11) return 'Selamat Pagi';
  if (hour >= 11 && hour < 15) return 'Selamat Siang';
  if (hour >= 15 && hour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

export function calculateTrialCountdown(
  trialDateStr: string,
  referenceDateStr: string = getTodayDateString()
): TrialCountdownInfo {
  const trialDate = parseLocalDate(trialDateStr);
  const today = parseLocalDate(referenceDateStr);

  const daysDiff = Math.round((trialDate.getTime() - today.getTime()) / MS_PER_DAY);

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
