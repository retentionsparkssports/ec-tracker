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

export function formatParentSalutation(parentName: string): string {
  const cleaned = parentName.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return 'Bapak/Ibu';
  }

  if (/^(bapak\/ibu|bapak|ibu)\s+/i.test(cleaned)) {
    return cleaned;
  }

  return `Bapak/Ibu ${cleaned}`;
}

export function buildWhatsappFollowUpUrl(params: {
  phone: string;
  parentName: string;
  childName: string;
  centerName: string;
  trialDateFormatted: string;
  trialTime: string;
}): string | null {
  const validWhatsapp = getValidIndonesianWhatsappNumber(params.phone);
  if (!validWhatsapp) {
    return null;
  }

  const salutation = formatParentSalutation(params.parentName);
  const message =
    `Halo ${salutation}, saya dari tim Education Consultant. ` +
    `Ingin mengonfirmasi jadwal trial ${params.childName} di ${params.centerName} ` +
    `pada ${params.trialDateFormatted} pukul ${params.trialTime}. Apakah jadwalnya masih sesuai?`;

  return `https://wa.me/${validWhatsapp}?text=${encodeURIComponent(message)}`;
}
