import { LeadClickType, TaskTrial, TaskType } from '../types/ec';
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
      return 'Halo Mom/Dad, sudah dapat pesan konfirmasi jadwal trial dari WA Sparks Education? Jika sudah, tolong di klik "Setuju" yaa biar terdaftar di sistem 🤗';
    case 'h3_reminder':
      return `Halo Mom/Dad, izin mengingatkan ${child} ada jadwal trial ${schedule} yaa, kalau perlu ganti jadwal atau ada pertanyaan bisa chat aku kapan aja ya 🙏🏻`;
    case 'h1_reminder':
      return `Halo Mom/Dad, besok ${child} jadi bisa ikut trial kan? Mohon datang lebih awal ya karena kelasnya akan mulai tepat waktu☺️`;
    case 'h0_reminder':
      // Tanpa jam trial, kalimat "jam ..." dilewati.
      return trial.trialTime
        ? `Halo Mom/Dad, hari ini ${child} ada jadwal trial jam ${trial.trialTime} yaa. Mohon datang lebih awal karena kelasnya akan mulai tepat waktu ☺️ Kalau ada kendala, kabari aku ya 🙏🏻`
        : `Halo Mom/Dad, hari ini ${child} ada jadwal trial yaa. Mohon datang lebih awal karena kelasnya akan mulai tepat waktu ☺️ Kalau ada kendala, kabari aku ya 🙏🏻`;
    case 'fu_after_trial':
      // Tombol FU hanya muncul untuk Tidak Hadir, jadi hanya ada satu template.
      return `Halo Mom/Dad, gimana trialnya? ${child} senang ngga pas di kelas? 😊`;
  }
}

/** Pesan FU Tugas Leads. Nama anak kosong menjadi "si kecil". */
export function buildLeadsMessage(
  type: LeadClickType,
  lead: { childName: string }
): string {
  const child = lead.childName.trim() || 'si kecil';

  switch (type) {
    case 'leads_fu_h1':
      return `Halo Mom/Dad, terima kasih sudah mengisi form di Sparks 😊 Boleh aku bantu info jadwal dan program yang cocok untuk ${child}? Kalau ada pertanyaan, chat aku kapan aja ya 🙏🏻`;
    case 'leads_fu_h3':
      return `Halo Mom/Dad, izin follow up ya, apakah masih ada yang ingin ditanyakan soal kelas untuk ${child}? Kalau mau, aku bisa bantu jadwalkan trial dulu biar ${child} bisa coba langsung ☺️`;
    case 'leads_fu_h5':
      return `Halo Mom/Dad, kalau masih tertarik, aku bisa bantu pilihkan jadwal trial yang pas untuk ${child} ya. Kalau belum cocok waktunya, kabari aku aja 🙏🏻`;
  }
}

/** Tautan wa.me, atau null jika nomor HP tidak valid. */
export function buildWhatsappUrl(phone: string, message: string): string | null {
  const validWhatsapp = getValidIndonesianWhatsappNumber(phone);
  return validWhatsapp
    ? `https://wa.me/${validWhatsapp}?text=${encodeURIComponent(message)}`
    : null;
}
