import { TaskTrial } from '../types/ec';
import { formatIndonesianFullDate } from './dateUtils';

/** Backend mengisi "-" untuk nilai kosong; untuk tampilan itu dianggap kosong. */
export function cleanPart(value: string | null | undefined): string {
  const text = (value ?? '').trim();
  return text === '-' ? '' : text;
}

/** "Sparks {brand}"; awalan tidak diulang bila nama brand sudah dimulai dengan "Sparks". */
export function formatBrand(businessUnit: string): string {
  if (!businessUnit) return '';
  return /^sparks\b/i.test(businessUnit) ? businessUnit : `Sparks ${businessUnit}`;
}

/**
 * Baris jadwal + lokasi di kartu tugas, khusus tampilan (tidak dipakai pesan WhatsApp).
 * Contoh: "Kamis, 24 Desember 2026, 13:15 WIB · Sparks Swim Karawaci, Tangerang"
 */
export function formatTaskScheduleLine(
  trial: Pick<TaskTrial, 'trialDate' | 'trialTime' | 'businessUnit' | 'centerName'>
): string {
  const time = cleanPart(trial.trialTime);
  const schedule = time
    ? `${formatIndonesianFullDate(trial.trialDate)}, ${time} WIB`
    : formatIndonesianFullDate(trial.trialDate);
  const location = [formatBrand(cleanPart(trial.businessUnit)), cleanPart(trial.centerName)]
    .filter(Boolean)
    .join(' ');
  return location ? `${schedule} · ${location}` : schedule;
}
