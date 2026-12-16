import { TaskTrial, TaskType } from '../types/ec';
import { daysBetween, formatIndonesianFullDate } from './dateUtils';
import { normalizePhoneNumber } from './leadIdentityUtils';

const MIN_DIGITS_AFTER_COUNTRY_CODE = 9;
const MAX_DIGITS_AFTER_COUNTRY_CODE = 12;

/**
 * Validates and normalizes an Indonesian mobile WhatsApp number to '628...' digits.
 *
 * Accepted input formats (spaces, hyphens, parentheses, dots allowed as separators):
 * - 08xxxxxxxxxx
 * - 8xxxxxxxxxx
 * - 628xxxxxxxxx
 * - +628xxxxxxxxx
 *
 * Rejects empty values, non-numeric text, landlines/non-mobile prefixes,
 * and numbers outside 9–12 digits after country code '62'.
 *
 * Note: Does NOT alter `normalizePhoneNumber()` used for KPI lead identity deduplication.
 */
export function getValidIndonesianWhatsappNumber(
  rawPhone: string | null | undefined
): string | null {
  if (typeof rawPhone !== 'string') return null;

  const trimmed = rawPhone.trim();
  if (!trimmed) return null;

  // Strip common visual phone separators (spaces, hyphens, parentheses, dots)
  let stripped = trimmed.replace(/[\s\-().]/g, '');

  // Allow a single leading '+' only
  if (stripped.startsWith('+')) {
    stripped = stripped.slice(1);
  }

  // Reject if any non-digit character remains (e.g. letters or extra '+')
  if (!/^\d+$/.test(stripped)) {
    return null;
  }

  let normalized = '';
  if (stripped.startsWith('62')) {
    normalized = stripped;
  } else if (stripped.startsWith('0')) {
    normalized = `62${stripped.slice(1)}`;
  } else if (stripped.startsWith('8')) {
    normalized = `62${stripped}`;
  } else {
    return null;
  }

  // Must be an Indonesian mobile number starting with 628
  if (!normalized.startsWith('628')) {
    return null;
  }

  const digitsAfterCountryCode = normalized.slice(2);
  if (
    digitsAfterCountryCode.length < MIN_DIGITS_AFTER_COUNTRY_CODE ||
    digitsAfterCountryCode.length > MAX_DIGITS_AFTER_COUNTRY_CODE
  ) {
    return null;
  }

  return normalized;
}

export function validateIndonesianWhatsappNumber(
  rawPhone: string | null | undefined
): boolean {
  return getValidIndonesianWhatsappNumber(rawPhone) !== null;
}

/**
 * Normalizes an Indonesian phone number to international '62' format
 * without '+' or any non-digit characters.
 */
export function normalizeIndonesianWhatsappNumber(rawPhone: string): string {
  return getValidIndonesianWhatsappNumber(rawPhone) ?? '';
}

export function formatWhatsappDisplay(rawPhone: string): string {
  const validWhatsapp = getValidIndonesianWhatsappNumber(rawPhone);
  if (validWhatsapp) {
    return `+${validWhatsapp}`;
  }

  const trimmed = rawPhone.trim();
  if (!trimmed) return '-';

  const normalized = normalizePhoneNumber(trimmed);
  return normalized ? `+${normalized}` : trimmed;
}

/** Pesan tugas. Book Confirm tidak membuka WhatsApp sehingga tidak punya pesan. */
export function buildTaskMessage(
  taskType: Exclude<TaskType, 'book_confirm'>,
  trial: Pick<TaskTrial, 'childName' | 'trialDate' | 'trialTime' | 'attendance'>,
  todayStr: string
): string {
  const child = trial.childName || 'si kecil';
  const daysUntil = daysBetween(todayStr, trial.trialDate);
  const day =
    daysUntil === 0
      ? 'hari ini'
      : daysUntil === 1
        ? 'besok'
        : `pada ${formatIndonesianFullDate(trial.trialDate)}`;
  const schedule = trial.trialTime ? `${day} pukul ${trial.trialTime}` : day;

  switch (taskType) {
    case 'wa_confirm':
      return 'Halo Mom/Dad, sudah dapat pesan konfirmasi jadwal trial dari Tele Marketing Sparks? Jika sudah, mohon diklik "Setuju" yaa Mom/Dad 🤗';
    case 'h3_reminder':
      return `Halo Mom/Dad, mengingatkan jadwal trial ${child} ${schedule} yaa 😊 Jika ada perubahan jadwal, kabari kami ya Mom/Dad 🤗`;
    case 'h1_reminder':
      return `Halo Mom/Dad, mengingatkan ${child} ada jadwal trial ${schedule} yaa 😊 Sampai bertemu, Mom/Dad 🤗`;
    case 'fu_after_trial':
      return trial.attendance === 'Hadir'
        ? `Halo Mom/Dad, terima kasih sudah mengajak ${child} trial 🤗 Bagaimana pengalaman ${child}? Kalau ada pertanyaan soal program atau paket, boleh langsung tanya ke saya yaa Mom/Dad 😊`
        : `Halo Mom/Dad, kami lihat ${child} belum sempat ikut trial 🙏 Mau kami bantu jadwalkan ulang di waktu yang lebih pas, Mom/Dad? 🤗`;
  }
}

/** Tautan wa.me, atau null jika nomor HP tidak valid. */
export function buildWhatsappUrl(phone: string, message: string): string | null {
  const validWhatsapp = getValidIndonesianWhatsappNumber(phone);
  return validWhatsapp
    ? `https://wa.me/${validWhatsapp}?text=${encodeURIComponent(message)}`
    : null;
}
